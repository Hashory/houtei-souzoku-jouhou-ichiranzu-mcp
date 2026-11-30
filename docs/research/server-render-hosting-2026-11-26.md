# サーバで描くときの置き場所（Cloudflare Workers・Cloud Run）

host-probe の結果から「PDF もプレビューもサーバで作る」形が候補になった（`docs/research/host-probe/results.md` のまとめ）。その置き場所として、Cloudflare Workers（wasm 版 Typst）と Google Cloud Run（ネイティブ版 Typst）を比べるための調べもの。

## Cloudflare Workers の制限（公式文書）

出典：https://developers.cloudflare.com/workers/platform/limits/ 、https://developers.cloudflare.com/workers/runtime-apis/webassembly/ 、https://developers.cloudflare.com/workers/platform/pricing/

| 項目 | Free | Paid |
|---|---|---|
| Worker の大きさ | 64 MiB（圧縮前）。「圧縮後の上限はなく、圧縮前の大きさだけを数える」 | 同じ |
| メモリ（isolate ごと） | 128 MB（JS のヒープと wasm の確保分を合わせて） | 同じ |
| CPU 時間（要求ごと） | 10 ms | 既定 30 秒、`limits.cpu_ms` で最大 5 分 |
| 起動時間 | グローバルスコープの実行を 1 秒以内 | 同じ |
| 料金 | — | 月 5 ドルから。要求 1,000 万回・CPU 3,000 万ミリ秒を含む |

- wasm は Worker と一緒にモジュールとして上げる必要がある（「WebAssembly.instantiate() は事前にコンパイルされたモジュールだけに対応」）。実行中に取ってきたバイト列から wasm をコンパイルする形は使えない見込み。
- **Free は CPU 10 ms なので描画は無理。Paid が前提。**

## 測ったもの

| もの | 大きさ | 備考 |
|---|---|---|
| `@brief-jetzt/wasm-typst` 0.18.0（無改変の Typst 0.15.1） | 24 MB（gzip -9 で 9.1 MiB） | `createTypstRenderer({ fonts, sources })` → `render({ type: "pdf" \| "svg", input, now })`。`input` は `sys.inputs` なので、今のテンプレート（`--input layout=…`）をそのまま渡せる |
| `@myriaddreamin/typst-ts-web-compiler` 0.7.0（typst.ts） | 27 MB（gzip -9 で 10.3 MiB） | |
| Noto Serif JP（noto-cjk の Serif2.003、SubsetOTF/JP、Regular） | 6.2 MB（gzip -9 で 5.0 MiB） | 髙・﨑・𠮷・壽・邊・齋 も入っている。ファミリー名は「Noto Serif JP」で、レイアウト層の `FONT_FAMILY`（"Noto Serif CJK JP"）と違う |
| Noto Serif CJK（OS の TTC） | 26 MB | 日・韓・中の5つが入った collection。そのまま載せるのは重い |
| ネイティブ CLI で basic.json を描く | PDF 17 KB・SVG 98 KB、0.74 秒・95 MB（raspi5、node 起動を含む） | |

- wasm（24 MB）とフォント（6.2 MB）を合わせても約 31 MB で、64 MiB に収まる。フォントは R2 に置かず、Worker にデータとして同梱する形もとれる。同梱できない・起動が遅いなら、R2 に置いて Cache API から読む。

## wasm 版 Typst を Node で動かした結果（raspi5、Node 26）

`@brief-jetzt/wasm-typst` 0.18.0 を pnpm で入れ、本体のテンプレート（`packages/template/src/ichiranzu.typ`）と `examples/basic.json` のレイアウトをそのまま渡した。入口のファイル名は `main.typ` にする必要がある。

| 項目 | OS の TTC（Noto Serif CJK、26 MB） | Noto Serif JP（SubsetOTF、6.2 MB） |
|---|---|---|
| **ネイティブ CLI との一致** | **PDF・SVG ともバイト一致**（同じフォントファイルを渡したとき） | フォントが違うので比べていない |
| 起動（wasm の読み込み＋フォント） | 0.11 秒＋0.11 秒 | 0.11 秒＋0.05 秒 |
| 1回目の PDF | 0.24 秒 | 0.23 秒 |
| 入力を変えた PDF（10回の平均） | 55 ms | 54 ms |
| SVG | 34 ms | 36 ms |
| 同じ入力を 20 回 | 毎回同じバイト列 | 毎回同じバイト列 |
| 最大 RSS（Node 本体の約 48 MB を含む） | 290 MB | 228 MB |

- 入力を変えながら 300 回描いても、RSS は 175 MB 前後で頭打ちになった（Noto Serif JP）。描くたびに増え続けることはなかった。
- Node 26 では `.wasm` を ESM で import すると「実験的機能」の警告が出る。本番の Node の版によっては、wasm を自前で読み込んで初期化する形にする。
- Node 本体（約 48 MB）を除いても 120 MB 前後を使っている。**Workers の 128 MB はぎりぎりか、超える見込み**（Workers 上では測っていない）。Cloud Run なら既定のメモリ（512 MiB）で足りる見込み。

## wasm の読み込み方と Node の版

24 MB の wasm を、2通りで読み込んで比べた（Noto Serif CJK の TTC を渡し、最初の PDF まで。時間はプロセスの起動から）。

| Node | `.wasm` を ESM で import（パッケージの typst.mjs） | fs で読んで `WebAssembly.instantiate`（自前） |
|---|---|---|
| 20.20 | フラグなしでは失敗。`--experimental-wasm-modules` を付ければ動く（1.08 秒、警告あり） | 動く（0.84 秒） |
| 22.23 | 動く（0.51 秒）。実験的機能の警告が出る | 動く（0.72 秒） |
| 24.22 | 動く（0.52 秒）。警告が出る | 動く（0.49 秒） |
| 26.13 | 動く（0.48 秒）。警告が出る | 動く（0.49 秒） |

- wasm の読み込み（コンパイル・初期化）自体は、どの版でも約 0.1 秒。起動の重さの主な原因にはならない。
- 自前で読み込む形は、どの版でもフラグも警告もなく動く。Buildpacks が選ぶ Node の版に左右されないので、本番はこちらにする（ADR 0002）。
- PDF は、どの版・どの読み込み方でも同じ 17,421 バイトだった。

## npm の 0.18.0 をソースから作り直した結果

`brief-jetzt/wasm-typst` を利用者の GitHub アカウントに fork し、公開時と同じ手順（upstream の CD.yaml から公開の手順だけを外したもの）を GitHub Actions で走らせた。

- 結果：**npm の 0.18.0 とバイト単位で同じだった**。
  - 公開されている 8 ファイル（`wasm_typst_bg.wasm` 25,188,037 バイトを含む）はすべて同じ。
  - 作り直した版の tarball（9,656,419 バイト）も、registry の tarball と同じ。sha1 は `dist.shasum` と、sha512 は `dist.integrity` と、npm の provenance（SLSA）に記録された digest とも一致した。
- ソース：upstream のタグ v0.18.0（コミット `428371bae6b98af58ce63c0a86754be77c95749c`）。npm の gitHead と provenance で確かめた。provenance には、公開した upstream の run（https://github.com/brief-jetzt/wasm-typst/actions/runs/38930840466 ）が記録されている。
- 詳しい記録（使ったワークフロー・比較スクリプト・結果の全文）は `docs/research/wasm-typst-repro/`。検証に使った fork は消したので、run は GitHub 上にはもうない。
- 道具の版：upstream の CD.yaml は rust（stable）・Node（latest）・ランナーを毎回最新で取ってくる。そこで、公開時の run のログから当時の版を読み取って固定した。
  - rustc・cargo 1.99.1（今の stable は 1.100.0）、Node 26.12.0、npm 11.20.0。
  - wasm-pack 0.15.0、wasm-bindgen 0.2.129、binaryen version_117、tsdown 0.23.0。
  - アクションはコミットで固定した。
- 注意：upstream の CD.yaml を今そのまま走らせても、同じ版ではビルドされない。作り直すには公開時の run のログに出ている版が要る。そのログは GitHub の保持期間が過ぎると消えるので、版を上げるときは、その版の道具の版をその時点で書き留めておく。消えたあとは、wasm の producers セクションと npm のメタデータ（`_nodeVersion`・`_npmVersion`）から辿る。

## 見込みと、まだ確かめていないこと

- **Cloud Run＋Node 上の wasm**：CLI と同じ PDF が出せること、Node 20〜26 で読み込めることは確かめた。Node のアプリとして Buildpacks で載せられる（Dockerfile もネイティブの typst も要らない）。まだ確かめていないのは、Cloud Run 上でのコンテナ自体の起動時間と、無料枠の中身。出典：https://docs.cloud.google.com/run/quotas
- **入力を URL に入れるとき**：`?` の後ろ（クエリ）はサーバ・CDN のアクセスログやブラウザの履歴に残りやすい。Cloud Run の自動のリクエストログがクエリまで含むかは、公式文書で確かめられなかった（https://docs.cloud.google.com/run/docs/logging は「リクエストログは自動で作られる」とだけある）。`#` の後ろはブラウザがサーバへ送らないので、`#` に入れてページの JS から POST する形なら、アクセスログに入力が残らない。

## 決めたこと（→ ADR 0002）

- 月 5 ドルの Workers Paid より、Cloud Run（無料枠の範囲で動かす）がよさそう。
- Cloud Run でも、Typst はネイティブ版ではなく Node 上の wasm 版で動かす。理由は2つ。
  - Buildpacks を使える（Dockerfile を書かず、ネイティブのバイナリをイメージに入れない）。セキュリティ上はこれが一番大きい。
  - Typst に任意のコードを実行される脆弱性があっても、wasm のほうが外へ突破されにくい（wasm は与えたもの以外のファイル・ネットワーク・プロセスに触れない）。
