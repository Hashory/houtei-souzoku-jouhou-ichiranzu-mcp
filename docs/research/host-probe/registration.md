# アプリごとの登録手順

登録する URL は `tools/host-probe/scripts/start.sh` が表示する `https://<ランダム>.trycloudflare.com/mcp`（`out/host-probe/public-url.txt` にもある）。認証はなし。Quick Tunnel を起動し直すと URL が変わるので、登録も消して作り直す（Claude は登録後に URL を変えられない）。

公式文書（下の出典）で確かめた内容。確かめられなかったところは「未確認」と書いた。

## Claude（Web・Desktop・スマホ）

接続は利用者の端末からではなく Anthropic のクラウドから来る。そのため公開 HTTPS（443）が要る。

**Free・Pro・Max の場合**

1. https://claude.ai/customize/connectors を開く（Customize > Connectors）。
2. 「Add」→「Add custom connector」を選ぶ。
3. 名前（例 `host-probe`）とサーバの URL を入れ、Continue を押す。
4. Authentication で「No sign-in」を選び、Add を押す。
5. チャットの「＋」→ Connectors で、会話ごとにオンにする。

**Team・Enterprise の場合**

- コネクタを追加できるのは Owner だけ。場所は Organization settings > Connectors →「Add」→「Custom」→「Web」。
- 追加したあと、各メンバーが自分で Connect する。

**条件と対応状況**

- Free で追加できる custom connector は1個まで。
- リモートのコネクタは claude.ai・Claude Desktop・モバイルアプリで使えると書かれている。
- 対話型のコネクタ（MCP Apps）は Web・Desktop・iOS・Android で表示できる。
  - iOS は WKWebView、Android は WebView で描く。
  - モバイルでは、サイドパネルと全画面表示がまだ使えない。
- custom connector には次の制約がある。
  - 組織によっては、app tools・サイドパネルなどが使えない。
  - 「Unverified」と表示されることがある。
- **未確認**
  - Web で追加したコネクタが、そのまま Desktop・スマホにも出るか（アカウント単位で共有される書き方だが、明記はない）。実機で見る。
  - モバイルアプリの中からコネクタを追加できるか。
  - 認証なしの custom connector でも、モバイルで画面が出るか。
- Claude Desktop の `claude_desktop_config.json` は、ローカル（stdio）のサーバ用。リモートのサーバはコネクタとして追加する。

**出典**

- https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp
- https://claude.com/docs/connectors/custom/add-unlisted
- https://claude.com/docs/connectors/building/testing
- https://support.claude.com/en/articles/13454812-use-interactive-connectors-in-claude
- https://claude.com/docs/connectors/building/mcp-apps/getting-started

## ChatGPT（Web）

今の公式手順は Plugins 画面から追加する形。「先に Developer Mode をオンにする必要はない」と書かれている。前の経路（Workspace settings > Apps > Create）は legacy 扱い。

**登録の手順**

1. https://chatgpt.com/plugins を開き、「＋」→「Add custom MCP server」を選ぶ。
2. 名前を入れる。Connection には URL を `/mcp` まで含めて入れる。
3. Authentication で「No authentication」を選ぶ。
4. 警告に同意し、「Create as a plugin」を押す。
5. 見つかったツールを確かめて、インストールする。
6. 新しいチャットで `@` を打ち、このプラグインを選ぶ。

**サーバを変えたとき**

- プラグインの詳細ページで「Refresh」を押す。
- 増えたツールは、初めは無効になっている。

**条件と対応状況**

- プランごとの扱い
  - Business・Enterprise・Edu：使える。
  - Pro：custom MCP は read/fetch の権限だけ。
  - Free・Plus：**未確認**。
- custom MCP は Web だけで、モバイルでは使えないと明記されている。スマホアプリでの確認は「使えない」ことの確認になる見込み。
- MCP Apps の標準（`_meta.ui.resourceUri`・`_meta.ui.csp`）に対応している。旧キーの `openai/widgetCSP` は互換のために残っている。
- `_meta.ui.domain` は、プラグインを提出するときだけ必須。

**出典**

- https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt-beta
- https://developers.openai.com/api/docs/guides/developer-mode
- https://developers.openai.com/plugins/deploy/connect-chatgpt
- https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt/
- https://developers.openai.com/plugins/reference
- https://developers.openai.com/plugins/changelog

## ChatGPT デスクトップアプリ・Codex

**デスクトップアプリ（Codex）**

1. Settings → MCP servers → Add server を開く。
2. 名前を入れ、「Streamable HTTP」を選んで URL を入れる。
3. Save を押し、アプリを再起動する。

**Codex CLI**

`~/.codex/config.toml` に次のように書く。

```toml
[mcp_servers.host_probe]
url = "https://<ランダム>.trycloudflare.com/mcp"
```

`codex mcp list` で確かめる。TUI では `/mcp`。

**未確認**

- 認証なしのサーバに、`auth` を何も書かずにつながるか。
- Codex で MCP App の画面が出るか。公式文書には書かれていない。openai/codex の issue #21019・#36765 では、表示できた報告と壊れている報告が混在している。
- チャット（ChatGPT モード）側で Web のプラグインが使えるか。

**出典**

- https://learn.chatgpt.com/docs/extend/mcp?surface=cli（developers.openai.com/codex/mcp からの転送先）
- https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt/
- https://github.com/openai/codex/issues/21019
- https://github.com/openai/codex/issues/36765

## Antigravity

1. 設定ファイルを開く。
   - IDE：エージェントのパネル上部の「…」→ MCP Servers →「Manage MCP Servers」→「View raw config」。
   - App：サイドバーの Customizations → Installed → MCP Servers。「Copy Config File Path」でファイルの場所が分かる。
2. `~/.gemini/config/mcp_config.json`（ワークスペース単位なら `<workspace>/.agents/mcp_config.json`）に次を書く。

   ```json
   { "mcpServers": { "host-probe": { "serverUrl": "https://<ランダム>.trycloudflare.com/mcp" } } }
   ```

3. 一覧に出てツールが見えることを確かめる。

**条件と対応状況**

- キーは `serverUrl` を使う。`httpUrl` は使えない。`url` の扱いは版によって食い違っている。
- 通信は Streamable HTTP だけで、古い HTTP+SSE は使えない。
- ツールが `ui://` のリソースを指していれば、画面（チャット内・サイドパネルなど）を出すと書かれている。
- **未確認**：CSP と `_meta.ui` の扱い。

**出典**

- https://antigravity.google/docs/mcp

## 共通

- MCP 公式の対応表（https://modelcontextprotocol.io/extensions/client-matrix ）の MCP Apps の列は、調査のときに読み取れなかった。
