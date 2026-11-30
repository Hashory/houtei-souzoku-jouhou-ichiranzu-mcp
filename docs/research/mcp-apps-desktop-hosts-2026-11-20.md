# デスクトップアプリの MCP Apps 対応（2026-11-20 調査）

公式ドキュメントと changelog から。実機での確認はまだ。

| アプリ | MCP Apps の画面 | 手元のサーバ（stdio） | スキル同梱で1回インストール | PDF 保存 | 外部アセット（CSP） |
|---|---|---|---|---|---|
| Claude Desktop（チャット） | 対応（公式に文書化） | 対応（config 編集か .mcpb をダブルクリック） | 不可（チャットはプラグイン内のローカルサーバを無視。.mcpb とスキルを別に入れる） | 対応（`app.downloadFile`、base64 で渡す） | 対応（`_meta.ui.csp` の resourceDomains 等） |
| Claude Code（Desktop の Code タブ） | 食い違い：quickstart は「UI を描画しない」、Desktop changelog（2026-08-25）は Code タブで表示できると読める | 対応 | 可（プラグインに SKILL.md と stdio サーバを同梱） | 未確認（ツールがローカルに書き出すことは可能） | 未確認 |
| Codex（今は ChatGPT デスクトップアプリ内のモード） | 食い違い：changelog に MCP app パネルの記述あり。公式文書は ChatGPT だけを保証。フォーラムに Codex で全ウィジェットが失敗する報告（未解決） | 対応 | 可（プラグイン。公開ディレクトリは許可制、marketplace add で配布） | 未確認 | ChatGPT では対応、Codex は未確認 |
| Antigravity | 文書なし（changelog に「MCP apps」の語が1回出るだけ）。独自のサイドパネル UI の仕組みはある | 対応 | 可（プラグインに SKILL.md と stdio サーバ。Marketplace・`agy plugin install`。Claude Code プラグインの取り込みも可） | 未確認（大きなバイナリ結果はファイルに保存される） | 未確認 |

- 全ホスト共通の懸念：仕様の CSP 例に `'wasm-unsafe-eval'` がなく、iframe 内で .wasm をコンパイルできるかはどのホストでも文書化されていない（要実機確認）。
- `ui/download-file` は仕様の draft にだけある（安定版 2026-01-26 にはない）。
- ui:// の HTML のサイズ上限はどこにも文書化されていない。Claude Code の MCP ツール出力は既定 25,000 トークンまで。
