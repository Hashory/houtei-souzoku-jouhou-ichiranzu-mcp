# 実装報告：v1 最小実装（初回マイルストーン）2026-11-12

BRIEF-IMPL.md の「最終報告に含めること」に沿って書く。実装は前のセッションで作られ、このセッション（仕上げ）では実装コードを書き換えず、テスト追加・整形・文書化だけを行った。

## 0. 状態の要約

| 完了条件（BRIEF-IMPL.md「検証」） | 結果 |
|---|---|
| 1. `vp check`／`vp test` が通る | **test は通る（34件 pass）。check は未完**：整形は通るようになったが、型検査のエラーが1件残る（第5章の1） |
| 2. `examples/basic.json` の `validate` が ok | ok（`daishu.json` も ok） |
| 3. `render` で PDF ができ、公式例と比べて大きく崩れていない | できる。目視比較は第2章 |
| 4. 2回 render して PDF がバイト一致 | 一致（第3章） |

## 1. 作ったもの

### パッケージ（pnpm ワークスペース、`vp` で check／test）
| パッケージ | 中身 |
|---|---|
| `packages/schema` | 入力スキーマ・配置スキーマ（JSON Schema と TS 型）、検証 `validateInput`。検証ルールは V-E01〜E10・V-P01・V-W01〜W06 の全部に実装箇所がある |
| `packages/layout` | 入力 → 配置 JSON（0.1mm 整数）。パターン「配偶者＋子」（1ページ）のみ。ISO 日付 → 和暦・算用数字の変換、文字幅の規則による行分け・段階縮小 |
| `packages/template` | Typst テンプレート `ichiranzu.typ`（描画専用。下 5cm への描画・未対応の線種は panic、`--input check=1` で文字幅の検査）、想定 typst 版 `TYPST_VERSION = "0.15.1"` |
| `packages/cli` | `validate`／`layout [-o]`／`render -o [--preview png\|svg]`／`schema [--input\|--layout]`。stdout は JSON、ログは stderr、終了コード 0〜4（DESIGN.md 6.3） |

- サンプル：`examples/basic.json`（法務太郎の家族、example1.typ と同内容）、`examples/daishu.json`（代襲、検証を通すところまで）
- 生成物：`out/basic.pdf`・`out/basic2.pdf`（2回目）・`out/basic-1.png`
- 文書：`docs/official-style.md`（C-01・C-02・C-09 の採寸と実装値の対照、typst 0.15.1・Noto Serif CJK JP の記録）、この報告

### テスト（`vp test`：3ファイル・**34件すべて pass**）
| ファイル | 件数 | 内容 |
|---|---|---|
| `packages/schema/tests/validate.test.ts` | 24 | 正常系（basic・daishu）、V-E 系のエラー、V-P01、警告 |
| `packages/layout/tests/layout.test.ts`（今回追加） | 3 | basic のゴールデン（`tests/golden/basic.layout.json` と文字列一致）、2回レイアウトしてバイト一致、同じ入力オブジェクトを2回渡しても一致し入力を書き換えない |
| `packages/cli/tests/cli.test.ts`（今回追加） | 7 | validate の正常系（終了 0）、検証エラー（終了 1）、壊れた JSON（終了 1）、ファイルなし・コマンドなし（終了 2）、render の `-o` なし（終了 2）、検証エラーで PDF を作らず終了 1、basic の render 成功と2回の PDF のバイト一致 |

- CLI の render テストは typst が見つからない環境では skip する（`HOUTEI_TYPST` か PATH 上の `typst`）。今回は `~/.local/bin` を PATH に入れて実行し、skip なしで通った。

## 2. basic の PDF と公式例の目視比較

`out/basic-1.png`（実装、150dpi）と `official-examples/ref-basic-1.png`（公式）を並べて見た。数値は画像から採寸したもの。

**BRIEF-IMPL.md の確認項目はすべて満たしている：**
- 左列に被相続人（最後の住所・最後の本籍・出生・死亡・（被相続人）・氏名）、その下に配偶者（住所・出生・（妻）・氏名）：公式と同じ並び
- 婚姻の二重線：被相続人の氏名の下から配偶者の住所の上まで、縦の二重線。公式と同じ形
- 子へのバス線：二重線の中ほどから右へ横線 → 縦のバス（x≒87.5mm、公式 86.4mm）→ 長男・二男の氏名の行へ横線。公式と同じ形
- 題名：上部中央に「被相続人　法務太郎　　法定相続情報」
- 作成者欄：系図・「以下余白」の下に枠つきで「作成日：」「作成者：住所」「氏名」の3行
- 下 50mm：空白（最下部の描画は作成者欄の下端で、用紙下端から 約 135mm 上）

**公式との違い（崩れではないが、寄せるかどうか判断が要るもの）：**
1. 書体：公式はゴシック、実装は明朝（Noto Serif CJK JP）
2. 題名の位置：公式は上端 約 38mm、実装は 約 22mm。系図全体も実装のほうが 約 11mm 上にある
3. 文字サイズ：公式 11pt、実装 10.5pt
4. 子の枠：公式は長男の「住所」と「出生」の間に空行がある（記入欄の名残）が、実装は詰めて書く
5. 作成者欄：公式は x 65〜165mm（幅 100mm）、実装は x 47〜163mm（幅 115mm）で左に広い。公式の氏名は「○○　○○」、実装は「法　務　一　郎」（字間空白）
6. 「以下余白」：公式は子の列の下の左寄り（x≒103mm）、実装は 約 8mm 右（x≒111mm）
7. 「（申出人）」：公式は半角に見える括弧、実装は全角
8. 二重線の間隔：公式 約 0.34mm、実装 0.6mm（実装のほうがはっきり二重に見える）
9. 公式 PNG の下部にある「※法定相続情報一覧図は、A4縦の用紙を…」は記載例の注意書きで、一覧図の本体ではないので実装には描かない（正しい）

## 3. 決定性（バイト一致）

- 配置 JSON：テストで2回レイアウトしてバイト一致を確認（pass）。ゴールデンとも一致
- PDF：`out/basic.pdf` と `out/basic2.pdf` は `cmp` で一致。このセッションで改めて CLI から render した `/tmp/r1.pdf` も `out/basic.pdf` と一致（計3回）。CLI テストでも2回の render の一致を確認（pass）
- 一致させている仕掛け：テンプレートで `#set document(date: none)`（作成日時を入れない）、typst 0.15.1 固定、配置 JSON は `--input` で渡して一時ファイルを作らない
- 前提の限界：フォントはシステムの Noto Serif CJK JP を使っており、フォントの版が違う機械では PDF が変わりうる（同梱は v1 の積み残し）

## 4. 設計文書と実装の食い違い・仮置きした点

### 文書と実装の食い違い
1. **フォントの同梱**：DESIGN.md 4.7・5.3・6.1 は「同梱し、システムフォントは使わない」。実装はシステムの Noto Serif CJK JP を使う（BRIEF-IMPL.md の「同梱は今回しない」に従った）
2. **書体**：RELEASE-SCOPE.md U-04 は「公式記載例は明朝系」とするが、見た範囲の公式記載例（Excel・PNG）はゴシック系。実装は U-04 どおり明朝
3. **C-09／U-06**：RELEASE-SCOPE.md は「公式例は和暦・算用数字」とするが、公式例の数字は「○」の伏せ字で、算用数字か漢数字かは確認できない。和暦であることだけが確認できた
4. **C-01**：RELEASE-SCOPE.md のたたき台（上 22mm・左右 20mm）と、公式 Excel のページ設定（上 19mm・左右 18mm、題名は 約 38mm から）が違う。実装はたたき台のまま
5. **C-02 の数値**：公式 PDF は本文 11pt・線幅 0.72pt、実装は 10.5pt・0.6pt（二重線は 0.5pt）。実装は草案 `template.typ` の値を引き継いでいる
6. **半角の幅**：DESIGN.md 4.6 は「半角＝0.5」、実装は 0.6（Noto Serif CJK JP の数字が実測 0.557em あり、0.5 だとはみ出すため。`packages/layout/src/text.ts` にコメントあり）
7. **配置 JSON の形**：DESIGN.md 3.3 の案に対し、実装は `font`（トップレベル）、`boxes[].lineHeight`、`edges[].stroke`・`gap`、`authorBlock` の `texts` などを追加している。`engine.fontId` にはフォント名を入れている
8. **Typst の実行方式**：DESIGN.md 6.1 は Wasm 統一を推すが、実装はネイティブ typst 呼び出し（RELEASE-SCOPE.md U-11 が優先）
9. **未実装のコマンド・オプション**：DESIGN.md 6.2 の `summary` コマンド、共通オプション `--draft` はない（BRIEF-IMPL.md の範囲外、U-09 の既定）。`--json` は受け付けるが常に JSON
10. **DESIGN.md 4.7 の Typst 側の幅検査**：テンプレートに検査モード（`--input check=1`）はあり、render は常にこれを付けて実行しているが、検査の失敗をテストとして確かめるケースはまだない

### 仮置きした点
- 余白・文字サイズ・線幅・作成者欄の寸法は草案の値（docs/official-style.md の対照表を見て Hashory が寄せ方を決める）
- 元号の1年目を「元年」と書く（公式例に例がない）
- 「（申出人）」を全角括弧で書く
- 兄弟間の縦の間隔（子の人数で 26mm／10mm／5mm）、「以下余白」の位置は草案の値
- 申出人が複数いる場合は全員に「（申出人）」（RELEASE-SCOPE.md C-06 のたたき台）

## 5. このセッションの作業で残った問題（未完）

1. **`vp check` が型エラー1件で通らない（未完）**：`packages/schema/src/validate.ts:103` の `const input = raw as InputDocument;` が TS2352（ajv の型ガードで `raw` の型が `{ [x: string]: {} }` に絞られ、`InputDocument` へ直接変換できない）。整形の問題を直したことで、整形の段の先にあった lint・型検査の結果が見えるようになったもの。直すには `raw as unknown as InputDocument` の1行の変更で足りる見込みだが、「整形以外のコード変更はしない」の指示に従い**手を付けていない**。ほかに警告 11件（`no-irregular-whitespace`＝コメント中の全角空白、`no-misused-spread`＝文字列の展開、`no-useless-spread`）があるが、警告なので check の失敗理由ではない
2. **整形で変わったもの**：`vp fmt` で 8ファイルを整形した（`package.json`、`packages/cli/package.json`、`packages/cli/src/index.ts`、`packages/layout/src/layout.ts`、`packages/layout/src/text.ts`、`packages/schema/src/layout.schema.json`、`packages/schema/src/validate.ts`、`packages/schema/tests/validate.test.ts`）。中身は改行・折り返しと、`package.json` のキーの並べ替え（`engines`・`packageManager` が末尾へ）のみ。整形後も test 34件・ゴールデン・PDF のバイト一致は変わらない
3. 公式 PDF（`basic-spouse-children.pdf`）は、この VM の poppler に日本語の文字データがなく、**文字を画像にできなかった**。線・枠の位置と、内容ストリームの文字サイズ・線幅だけを確認した。文字の配置は `ref-basic-1.png` で確認した

## 6. 11/24 までの積み残し

- `vp check` を通す（上の型エラー1件。警告の扱いも決める）
- C-01・C-02 の確定：公式例に寄せるか（余白・題名の位置・11pt・線幅・作成者欄の寸法・書体）を Hashory が判断し、定数とゴールデンを更新
- C-09 の確定：算用数字か漢数字か（公式例からは判別できない）
- 残りのパターンのレイアウト：子のみ（一本線）、配偶者＋父母、配偶者＋兄弟姉妹（C-03）、代襲（C-04、「（昭和○年○月○日死亡）」の表記）
- ページ分割と接続記号（P5、C-07・C-08）
- フォントの同梱（DESIGN.md 5.3。PDF の再現性の前提）
- Typst 側の幅検査（`check=1`）が失敗するケースのテスト、パターンごとのゴールデン
- `summary` コマンド、スキル（SKILL.md）
- Hashory の判断待ち：U-11（ネイティブ先行）、U-12（リリース形態・ライセンス、npm 公開はしない）、U-25（監修）、U-09（下書き）
