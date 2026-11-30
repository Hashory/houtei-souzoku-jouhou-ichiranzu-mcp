# MCP Apps のホスト事情（2026-11-20 調査、公式ドキュメント中心）

- 対応ホスト（MCP 公式 client matrix）：Claude（web・Desktop・モバイル）、ChatGPT、VS Code Copilot、M365 Copilot、Cursor ほか。Gemini は載っていない。
- Web で使うにはリモートの公開 HTTPS サーバが必須（Claude.ai・ChatGPT とも）。ローカル stdio は Claude Desktop だけ。ChatGPT には開発用の Secure MCP Tunnel あり。
- 利用者が自分で追加できる：Claude はカスタムコネクタ（Free は1個まで）。ChatGPT は chatgpt.com/plugins の「Add custom MCP server」で個人用プラグイン（どのプランで可能かは未確認）。公開ディレクトリ掲載は審査あり。
- 認証は両ホストとも「なし」を選べる。OAuth（DCR 等）も可。
- PDF 保存：Claude は `app.downloadFile`（ext-apps 1.1.2+、確認ダイアログあり。`<a download>`・blob: は不可）。ChatGPT は iframe 生成ファイルの保存手段が文書化されていない → サーバが一時 URL で配る形が必要になりそう。
- スキル（SKILL.md）：ChatGPT（プラグインに同梱可、MCP 依存を宣言可）、Gemini（アップロード可）とも利用者が使える。MCP サーバの instructions・ツール説明でもモデルに指示できる。
- Gemini：カスタム MCP は米国・英語・個人アカウント限定。MCP Apps の UI は審査制の Connected Apps Platform（プレビュー）の一部のみ。日本の利用者向けホストとしては現状使えない。
- 出典 URL は調査時の会話ログを参照（modelcontextprotocol.io/extensions/client-matrix、support.claude.com 11175166・13454812、claude.com/docs/connectors/building/mcp-apps/*、developers.openai.com/plugins/*、support.google.com/gemini 17209137・17094296）。
