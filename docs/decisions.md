# 決定事項（構想の整理）

docs/archive/ の BRIEF*.md・DESIGN.md・RELEASE-SCOPE.md は参考資料扱い。書き換えてよい。

## 利用者と価値

- 利用者：MCP Apps が使えるサービス・アプリを使える人。スマホでアプリを入れる感覚で使える程度の人。CLI・JSON を触る人ではない。MCP Appsに対応していなくてもMCPに対応していれば良い。
- 対象アプリ：ChatGPT（Web・スマホ・デスクトップ）・Claude（Web・スマホ・Desktop）・Antigravity, Gemini Web。描画を公開サーバに置くので、Web 版とスマホも同じ経路で対象にできる（→ docs/adr/0002）。
- 価値の核：一問ずつ聞いて確認してくれること（スキル／会話）＋様式に当てはまらない家族構成でも崩れず描けること。CLI は作らない。

## 版の範囲

- v1 = スキル＋MCP App まで入った完成形。
- v0.1 の家族構成：配偶者＋子／子のみ／代襲（1ページに収まる範囲）。対応外の家族構成は「対応外」と伝えて止める。配偶者＋父母・配偶者＋兄弟姉妹・ページ分割など、より広い家族構成。

## 作り

- 構成：pnpm workspace に2パッケージだけ置く（Vite＋を使用する, pnpmを操作しない）。Vite+ の雛形（`vp create vite:monorepo`）にならい、デプロイするものは `apps/` に置く。各パッケージは `src/` に .ts を平たく並べ、フォルダを細かく分けない。
  - `apps/mcp-server`：MCP サーバ。入力の検証・レイアウト・和暦・Typst テンプレート・wasm での描画・保存ページ・ツールと instructions を全部ここに持つ。ビルドせず、Node 24 が .ts をそのまま動かす。入力の形は zod 1本で書き、ツールの inputSchema にもそれを使う。
  - `apps/mcp-apps-view`：MCP App の画面。Vue（Vue 本体と @vitejs/plugin-vue だけ。状態管理などは入れない）で作り、HTML 1枚にまとめてビルドする。mcp-server が画面リソースとして返す。
  - ツールは2つ：`create_ichiranzu`（AI が呼ぶ。検証して、作れたら保存ページの URL を返す）と `render_ichiranzu_preview`（画面だけが呼ぶ。プレビューの SVG と PDF を返す）。画面は、ツールの入力を受け取ってから callServerTool で後者を呼ぶ（host-probe で全ホストで動いた経路）。
  - テストは mcp-server の描画関数（wasm）を直接呼び、同じ入力から同じ PDF が出ることを確かめる。
  - 例示データ（basic.json・daishu.json）はテストの入力として `apps/mcp-server/tests/` に置く。
- 描画場所：公開 HTTPS の MCP サーバ1つ（Cloud Run、Node）で Typst の wasm を動かし、PDF とプレビュー（SVG）を作る。→ docs/adr/0002（0001 を置き換え）
- MCP App の画面の役割：プレビューの表示と、案内を分かりやすく出すこと（と保存口）。描画はしない。画面はツールの結果を表示するだけで、1回のツール呼び出しで1枚の画面が出る形にする。
- 将来（メモ）：App Tool（AI から表示中の画面へデータを渡す）が動き、ホストが画面内の wasm を公式に許すようになったら、画面の中で描くクライアント完結にする。今は作らない。
- 実行環境：Google Cloud Run。
  - Node 24（ローカルも `vp env pin` で 24 に固定）。
  - Buildpacks（Node・pnpm workspace）でビルドする。
  - 第2世代、CPU 1、メモリ 512 MiB、同時処理数 2、最大インスタンス 1、最小インスタンス 0（ゼロまで縮める）。
- デプロイ：Cloud Build のトリガー（GitHub アプリでリポジトリとつなぐ）が、main への push で Buildpacks でビルドし、Cloud Run にデプロイする。結果は GitHub の Checks に出る。トリガーとサービスの設定は Cloud Run のコンソールで作る（リポジトリには置かない）。GitHub Actions と Terraform は使わない。
- 個人情報：AI がツールの入力としてサーバへ渡す。サーバは保存せず、ログにも残さない。→ docs/adr/0004
- Typst の wasm：Typst 公式は wasm を配っていないので、`@brief-jetzt/wasm-typst` 0.18.0（無改変の 0.15.1）を版固定で使う。自前ではビルドしない（npm の版が upstream のソースから同じものとして作り直せることを確かめた。記録は docs/research/wasm-typst-repro/）。要求ごとに新しい worker で閉じ込めて動かす。→ docs/adr/0003
- 保存口：ホストが downloadFile に対応していれば downloadFile（PDF を埋め込む）。対応していなければ、openLink で保存ページを開く（入力は URL の # の後ろに入れ、? には入れない）。→ docs/adr/0005
- UI なしでも会話とツールだけで完結させる。画面が出ないアプリには、保存ページへのリンクをツールの結果で返す。理想はプレビューが App の画面に出ること。
- スキルの届け方：SKILL.md を1本の正とし、核（一問ずつ・推測で埋めない・法的に断定しない）は MCP サーバの instructions・ツール説明にも入れる。公開サーバ1つでつなぐ形（docs/adr/0002）では、Claude・ChatGPT の Web 版などはコネクタしか入れられず、スキルを一緒に配れない。どのアプリでも届くのは instructions・ツール説明のほうなので、核はそこだけで足りるように書く。SKILL.md をプラグインなどで一緒に入れられるアプリでの配り方は未決。
- フォント：明朝の Noto Serif CJK JP を丸ごと（サブセットにせず）サーバに同梱する（異体字の欠けを防ぐ、同じ入力から同じ PDF）。→ docs/adr/0006
  - ファイルは Debian の fonts-noto-cjk 1:20230817+repack1-3 の `NotoSerifCJK-Regular.ttc`（SHA-256 `93069d8e9e45d515cc421c971a79e6a5777704b348e36a9ef86578bf58adef77`）。`apps/mcp-server/fonts/` に OFL と一緒に置く。
  - 2件同時に描いたときの最大メモリは約 427 MB（raspi5 で測定）。512 MiB に収まるが余裕は小さい。
- 見た目：公式記載例に寄せる（11pt、題名・作成者欄の位置などを docs/official-style.md の採寸値へ）。書体は明朝にする（見た範囲の公式記載例はゴシック）。
- MCP Apps の実機確認は host-probe で済ませた（ChatGPT・Claude の Web とスマホ、Antigravity、Gemini Web。Claude Desktop・ChatGPT デスクトップ・Codex は Web と同じと見て見送り）。結果は docs/research/host-probe/results.md。

## 実装の進め方

1. 2パッケージに組み替える（schema・layout・template を mcp-server の src へ、cli を消す）。
2. mcp-server：wasm で PDF・SVG を描く関数と、それを呼ぶツール1つ。画面が出ないアプリ向けに、保存ページへのリンクも結果に入れる。
3. mcp-apps-view：プレビューと案内の表示、保存ボタン（downloadFile が使えなければ openLink で保存ページ）。
4. Cloud Run へのデプロイ（Cloud Build のトリガー）。
5. instructions・ツール説明と SKILL.md。
6. v0.1 を完成させる。
7. なるべくシンプルな実装にする。


## その他

- Google AI Challengeに応募する。
