# 結果の記録表

## まとめ（保存方法）

- **downloadFile**：埋め込み（base64 の resource）は ChatGPT Web・Claude Web で保存できた。resource_link は ChatGPT Web・Claude Web とも動かない（すぐ isError が返り、サーバへの取得も来ない）。ChatGPT Android（スマホ）と Antigravity では、どちらの形も動かない。
- **openLink**：サーバの PDF の URL は、Claude Web・Claude Android・ChatGPT Web・ChatGPT Android・Antigravity のすべてで開けた。画面で作った PDF を data: URL・blob: URL で渡すと、Claude Web・Claude Android・ChatGPT Web・Antigravity のすべてで開けなかった（ChatGPT Android はキャッシュされた古い画面が出て、この2つは試せていない）。
- **方針の案（Hashory）**：openLink をベースラインにし、downloadFile が使えるホストではそちらを使う（hostCapabilities.downloadFile の有無で切り替え、失敗したら openLink に落とす）。
- **うまくいったかを画面から知る方法**：
  - downloadFile：使えるかは ui/initialize の hostCapabilities.downloadFile の有無で前もって分かる（Web 版はあり、Android 2つと Antigravity はなし）。呼んだ結果は、保存を受け付ければ `isError: false`（ChatGPT Web・Claude Web とも、確認ダイアログの分か約2秒後に返る）、resource_link のように受け付けなければ `isError: true`、非対応なら Method not found のエラー。ただし `isError: false` が「ファイルが実際に保存された」ことまで保証するかは未確認（保存先の選択を利用者が取り消した場合の返り値は試していない）。
  - openLink：Claude 系は開けない URL（data:・blob:）に `isError: true` を返し、https の URL には `isError: false` を返した。ChatGPT は `{}`（isError なし）を返し、成否を区別できない。実際にブラウザで開いたかは画面からは分からない。
  - `<a download>`・window.print：どのホストでも例外も返り値もなく、動いたかは画面から分からない。window.open は戻り値が null（止められた）で判定できる。
- **方針の案（Hashory、検討中）**：PDF はサーバで作り、画面はプレビューだけにする。Antigravity は画面内で wasm が動かず、openLink はサーバの URL しか開けないため、サーバで作る形なら全ホストで同じ経路になる。ただし個人情報入りの入力がサーバに届き、作った PDF を openLink 用に一時的にサーバへ置くので、「サーバは状態を持たず、個人情報を通さない」という前提が変わる。プレビューは、レイアウト層の座標を画面の JS で canvas・SVG に描けば wasm なしで出せる（FontFace(ArrayBuffer) と canvas は全ホストで動いた）。
- **PDF のリンク（# と ?）**：Gemini Web が返した URL から、どちらの形でも保存できた。`?` の形は入力（氏名・住所など。圧縮しただけで暗号化はしていない）が HTTP の要求そのものに載るので、サーバ・ロードバランサ・プロキシのアクセスログに残りうる。`#` の後ろはブラウザがサーバへ送らない（ブラウザの履歴には、どちらの形も残る）。`#` は保存ページを1枚挟むぶん、案内・保存し直し・スマホの共有ボタン・URL の崩れの表示を出せる。→ **`#` の形を使う案**。
- **残る問い**：openLink で開けるのは http(s) の URL だけなので、openLink に落ちたときは PDF をどこかの URL に置く必要がある。個人情報入りの PDF をサーバに置かない形（例：画面で暗号化して一時的に置き、鍵は URL の `#` 以降に入れてサーバへ送らない）を考える必要がある。

## 接続とあいさつ

| 項目 | 見る場所 | Claude Web | Claude Desktop | Claude iOS | Claude Android | ChatGPT Web | ChatGPT スマホ | ChatGPT デスクトップ | Codex | Antigravity | Gemini Web |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 登録できた | 手作業 | ○ | 見送り | ○（Web のコネクタがそのまま出る） | | ○ | | 見送り | 見送り | ○ | ○ |
| initialize が来た（clientInfo） | ログ | ○ 注C1 | 見送り | | | ○ 注1 | | 見送り | 見送り | ○ 注A1 | ○ 注G1 |
| MCP Apps 拡張を宣言している | ログ（MCP Apps 拡張の宣言） | ○（会話時のみ） | 見送り | | | ○ | | 見送り | 見送り | ○ 注A1 | × |
| `probe_server_echo` が AI から見えない | プロンプト 1 | ○ | 見送り | | | ○ | | 見送り | 見送り | ○ | × 見える |
| 画面が出た（resources/read が来た） | ログ・目視 | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | ×（resources/read が来ない） |
| hostInfo（名前・版） | `init.result` | Claude / 1.0.0 | 見送り | claude-ios / 1.261116.19（iPad） | ClaudeAndroid / 1.261123.19 | chatgpt / unknown | chatgpt / 0.0.1 | 見送り | 見送り | Antigravity / 1.0.0 | − |
| protocolVersion | `init.result` | 2026-01-26 | 見送り | 2026-01-26 | 2026-01-26 | 2026-01-26 | 2026-01-26 | 見送り | 見送り | 2026-01-26 | − |
| hostCapabilities（downloadFile・serverTools・updateModelContext・message など） | `init.result` | ○ 注C2 | 見送り | △ downloadFile なし | △ downloadFile なし | ○ 全部あり 注2 | △ downloadFile なし | 見送り | 見送り | △ 注A2 | − |
| hostContext（platform・displayMode・availableDisplayModes） | `init.result` | web / inline / inline,fullscreen | 見送り | mobile / inline / inline,fullscreen | mobile / inline / inline,fullscreen | web / inline / inline,fullscreen | mobile / inline / inline,fullscreen | 見送り | 見送り | web / inline / inline のみ | − |
| 画面の origin | `init.env` | `<32桁hex>.claudemcpcontent.com` | 見送り | `<32桁hex>.claudemcpcontent.com` | | `mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com` | | 見送り | 見送り | `<hash>-h<数字>.scf.usercontent.goog`（href は blob:） | − |
| 画面 HTML のキャッシュ（2回目の servedAt が新しいか） | プロンプト 8 | キャッシュする 注C3 | 見送り | | | | | 見送り | 見送り | しない（毎回 resources/read） | − |

## データの受け渡し

| 項目 | 見る場所 | Claude Web | Claude Desktop | Claude iOS | Claude Android | ChatGPT Web | ChatGPT スマホ | ChatGPT デスクトップ | Codex | Antigravity | Gemini Web |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tool-input が届く | `tool.input` | ○（partial も） | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| tool-result が届く | `tool.result` | ○ 注C4 | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| App Tool を AI が呼べる（probe_fill_form） | `apptool.fill` | × 注C5 | 見送り | | | × 注6 | | 見送り | 見送り | × 注A3 | × |
| App Tool の呼び出しがサーバに届かない | ログ | −（呼ばれず） | 見送り | | | −（呼ばれず） | | 見送り | 見送り | **× 注A3** | ○（呼ばれず） |
| App Tool で結果を読める（probe_get_results） | `apptool.results` | × 注C5 | 見送り | | | × 注6 | | 見送り | 見送り | × 注A3 | × |
| callServerTool | `server.callTool` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| update-model-context が AI に届く | `model.updateContext`＋プロンプト 5 | × 注C6 | 見送り | ○ | ○ | ○ 注3 | ○ | 見送り | 見送り | ○ 注A4 | ×（画面なし） |
| ui/message で AI が返事をする | `model.message`（user） | △ 注C7 | 見送り | | | ○ | | 見送り | 見送り | ○ | − |

## wasm と CSP

| 項目 | 見る場所 | Claude Web | Claude Desktop | Claude iOS | Claude Android | ChatGPT Web | ChatGPT スマホ | ChatGPT デスクトップ | Codex | Antigravity | Gemini Web |
|---|---|---|---|---|---|---|---|---|---|---|---|
| WebAssembly.compile | `wasm.compile` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | **×** | − |
| WebAssembly.instantiate | `wasm.instantiate` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | − | − |
| new Function（unsafe-eval） | `eval.newFunction` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | × | − |
| blob: Worker＋wasm | `worker.blob` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | × | − |
| 実際の CSP（originalPolicy を注に写す） | `cspViolations` | 注C8 | 見送り | | | 注4 | | 見送り | 見送り | 注A5 | − |
| fetch：検証サーバ（connect） | `csp.fetch.self` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| fetch：jsDelivr（connect） | `csp.fetch.cdn` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| fetch：宣言外が止められる | `csp.fetch.undeclared` | ○ | 見送り | ○ | ○ | ○ | × | 見送り | 見送り | ○ | − |
| @font-face：jsDelivr（resource） | `csp.fontface.cdn` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| @font-face：connect だけのオリジンが止められる | `csp.fontface.connectOnly`（loaded=false で ○） | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| `<script src>`：jsDelivr（SRI つき） | `csp.script.cdn` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |

## フォントと PDF

| 項目 | 見る場所 | Claude Web | Claude Desktop | Claude iOS | Claude Android | ChatGPT Web | ChatGPT スマホ | ChatGPT デスクトップ | Codex | Antigravity | Gemini Web |
|---|---|---|---|---|---|---|---|---|---|---|---|
| FontFace(ArrayBuffer) | `font.arraybuffer` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| @font-face：blob: | `font.blobUrl` | × | 見送り | × | × | × | × | 見送り | 見送り | × | − |
| canvas で欠けなし（𠮷 など） | `font.canvas`（status・user） | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| pdf-lib で PDF（英字） | `pdf.ascii` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| pdf-lib＋fontkit で日本語 PDF（所要 ms も） | `pdf.ja` | × 注7（作成は 76ms） | 見送り | ○ | ○ | × 注7（作成は 74ms） | ○ | 見送り | 見送り | × 注7（作成は 59ms、保存できず未確認） | − |
| 保存：downloadFile（埋め込み） | `save.downloadFile` | ○ | 見送り | × Method not found | × Method not found | ○ | × | 見送り | 見送り | × Method not found | − |
| 保存：downloadFile（resource_link） | `save.downloadFileLink` | × isError | 見送り | × Method not found | × Method not found | × isError | × | 見送り | 見送り | × Method not found | − |
| 保存：`<a download>`＋blob | `save.anchorBlob` | × | 見送り | | | × | | 見送り | 見送り | × | − |
| 保存：`<a download>`＋data | `save.anchorData` | × | 見送り | | | × | | 見送り | 見送り | × | − |
| 保存：window.open | `save.windowOpen` | × | 見送り | | | × | | 見送り | 見送り | × | − |
| 印刷：window.print | `save.print` | × | 見送り | | | × | | 見送り | 見送り | × | − |
| openLink でサーバの PDF | `save.openLink` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| openLink で画面の PDF（data: URL） | `save.openLinkData` | × | 見送り | × | × | × | −（キャッシュされた画面で試せず） | 見送り | 見送り | × | − |
| openLink で画面の PDF（blob: URL） | `save.openLinkBlob` | × | 見送り | × | × | × | −（キャッシュされた画面で試せず） | 見送り | 見送り | × | − |
| サーバで描いた SVG を画面に表示（プレビュー） | `render.svg` |  | 見送り | ○ |  |  |  | 見送り | 見送り |  |  |
| downloadFile（サーバで描いた PDF、日本語が正しい） | `render.downloadFile` |  | 見送り |  |  |  |  | 見送り | 見送り |  |  |
| openLink で # の保存ページ → PDF を保存 | `render.openLinkFragment`＋保存ページの報告 |  | 見送り |  |  |  |  | 見送り | 見送り |  |  |
| openLink で ? の GET → PDF を保存 | `render.openLinkQuery` |  | 見送り |  |  |  |  | 見送り | 見送り |  |  |
| 画面なし：probe_pdf_link の URL がそのまま表示される | チャット |  | 見送り |  |  |  |  | 見送り | 見送り |  | ○（ハッシュ一致） |
| 画面なし：# のリンクから PDF を保存 | 保存ページの報告 |  | 見送り |  |  |  |  | 見送り | 見送り |  | ○ |
| 画面なし：? のリンクから PDF を保存 | ログ（render via get） |  | 見送り |  |  |  |  | 見送り | 見送り |  | ○ |

## 表示と保存領域

| 項目 | 見る場所 | Claude Web | Claude Desktop | Claude iOS | Claude Android | ChatGPT Web | ChatGPT スマホ | ChatGPT デスクトップ | Codex | Antigravity | Gemini Web |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 高さの自動追従 | `display.grow` | ○ | 見送り | | | ○ | | 見送り | 見送り | ○ | − |
| fullscreen | `display.fullscreen` | ○ | 見送り | | | ○ | | 見送り | 見送り | ×（inline が返る） | − |
| pip | `display.pip` | ×（fullscreen が返る） | 見送り | | | × 注5 | | 見送り | 見送り | ×（inline が返る） | − |
| inline に戻る | `display.inline` | ○ | 見送り | | | ○ | | 見送り | 見送り | ○ | − |
| localStorage | `storage.local` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| sessionStorage | `storage.session` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| IndexedDB | `storage.idb` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| cookie | `storage.cookie` | ○ | 見送り | × | × | ○ | × | 見送り | 見送り | × | − |
| /report へ POST | `report.post` | ○ | 見送り | ○ | ○ | ○ | ○ | 見送り | 見送り | ○ | − |
| クリップボードへコピー | `report.clipboard` | △ 注C9 | 見送り | | | ○ | | 見送り | 見送り | | − |

## 注

（ホストごとの気づき、AI が指示どおりに呼ばなかった例、originalPolicy の写しなど）

### ChatGPT Web（runId 2026-11-26T05-03-06-346Z-fq5ry1）

- 注1：接続元は2種類あった。登録時（tools/list・resources/read）は UA・clientInfo とも `openai-mcp/1.0.0`。会話中のツール呼び出し（probe_open・画面からの probe_server_echo）は `openai-mcp/1.0.0 (Codex)`。どちらも最初に `server/discover`（protocolVersion 2026-07-28）を送り、サーバ（SDK 2.4.0）が 400 を返すと `initialize`（2025-11-25）でつなぎ直す。capabilities に `experimental.openai/visibility`。2回目の discover は MIME に `text/html+skybridge` も挙げていた。
- 注2：downloadFile・openLinks・serverTools・serverResources・logging・message（text・image・resourceLink・resource）・updateModelContext（text・image・resource・resourceLink・structuredContent）・sandbox.csp（宣言どおり）。experimental に `openai/modelContext`・`openai/message`（draft）・`openai/skillsDeepLinks`・`openai/sourceViews`。
- 注3：update-model-context の要求は成功し、送った内容が `hostContext["openai/modelContext"]` として画面へ戻ってきた（約44秒後に null に戻った）。プロンプト 5 で、AI はツールを呼ばずに runId を正しく答えた。
- 注4：ChatGPT Web の実際の CSP。`'wasm-unsafe-eval'`・`'unsafe-eval'`・`blob:`（script・worker）が入っている。font-src には `blob:`・`data:` がない。
  `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' 'unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src blob:; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src-elem 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src-attr 'unsafe-inline'; img-src 'self' data: https://cdn.jsdelivr.net; font-src 'self' https://cdn.jsdelivr.net; connect-src 'self' <検証サーバ> https://cdn.jsdelivr.net; media-src 'self' https://cdn.jsdelivr.net; object-src 'none'; frame-src 'none'; base-uri 'self'`
- 注5：availableDisplayModes に pip がない。pip を求めると、ホストは `mode: "fullscreen"` を返して表示は変わらなかった。
- downloadFile は、埋め込み（base64 の resource）なら保存できた。resource_link は即座に `isError: true` が返り、サーバへの取得も来なかった。
- `<a download>`（blob・data）・window.open・window.print は何も起きなかった（例外も出ない）。
- 注6：App Tools は AI に見えない。AI は「使える host-probe のツールは probe_open のみ」と答え、probe_fill_form・probe_get_results を呼べなかった。画面の通信記録にも、ホストから画面への `tools/list`・`tools/call` が1件もない（basic-host では来る）。画面は `appCapabilities.tools.listChanged` を宣言しているが、ChatGPT Web はそれを使っていない。
- probe_server_echo（visibility: app）も AI からは見えなかった（「probe_open のみ」）。visibility は守られている。
- ui/message：画面から送った文が会話にユーザーの発言として入り、AI が「受け取りました」と返した。
- 注7：downloadFile で保存した PDF は、日本語の部分が真っ白だった（文字列としては入っている）。ホストのせいではなく pdf-lib＋fontkit の問題で、手元の Node で同じ PDF（同じ 21,529 バイト）を作ると再現した。PyMuPDF で描いて確かめた結果：

  | フォント | subset: true | subset: false |
  |---|---|---|
  | Noto Sans JP 2.004 SubsetOTF（CFF・CID） | 日本語が真っ白（埋め込んだフォントを MuPDF が読めない） | 別の字（嚶・＋）になる |
  | Noto Sans JP 可変 TTF（google/fonts） | 一部の字だけ・既定の太さが Thin | 未確認 |
  | 上の可変 TTF を fontTools で wght=400 に固定した静的 TTF | 一部の字だけ出る | **全部正しく出る**（PDF 3.4MB、作成 0.9 秒） |

  pure JS（pdf-lib）の予備経路で日本語を出すには、静的な TTF をサブセットなしで埋め込むしかない（ファイルが大きい）。iframe 内描画は Typst の wasm が本線で、ChatGPT Web の CSP はそれを許している（注4）。
- クリップボード：「結果を JSON でコピー」は動いた。

### Claude Web（runId 2026-11-26T05-17-47-152Z-pdzyz3、2回目 2026-11-26T05-29-12-518Z-wk4cle）

- 注C1：接続元は3種類。登録時は UA `python-httpx/0.28.1`・clientInfo `Anthropic`（initialize だけ、MCP Apps 拡張の宣言なし）。会話時は UA `Claude-User`・clientInfo `Anthropic/Toolbox` と `Anthropic/ClaudeAI`（拡張 `io.modelcontextprotocol/ui` を宣言）。ChatGPT と同じく、まず `server/discover` を送って 400 なら initialize へ落ちる。
- 注C2：openLinks・downloadFile・updateModelContext（text・image）・message（text だけ）・serverTools（listChanged）・serverResources（listChanged）・logging・sandbox.csp（宣言どおり）。experimental はなし。hostContext に toolInfo（呼ばれたツールの定義）・safeAreaInsets・`styles.css.fonts`（Anthropic のフォントの @font-face）も入る。
- 注C3：Claude は tools/call より前に resources/read で HTML を取る（05:17:37 に取得、05:17:47 に呼び出し）。2回目の probe_open では resources/read が来ず、画面の servedAt も1回目と同じだった。HTML を変えたら、コネクタの入れ直しなどが要りそう（未確認）。
- 注C4：tool-result の content に、ホストが英文を1つ足していた（「This tool call rendered an interactive widget in the chat. The user can already see the result — do not repeat it…」）。
- 注C5：App Tools は AI に見えない。ホストから画面への `tools/list`・`tools/call` が1件もない（ChatGPT Web と同じ）。AI は代わりに `read_widget_context`（ウィジェットの今の内容を読む Claude 側のツール）があると言っていた。画面の状態を AI に読ませる別の道として使えるかもしれない（未検証）。
- 注C6：update-model-context は成功を返したが、AI は「runId は受け取っていない」と答えた。ChatGPT Web と違い、少なくとも次の発言の時点では AI に渡っていない。
- 注C7：ui/message は自動では送られず、入力欄に文が入る形だった。利用者が送信すると、AI が「受け取りました」と返した。
- 注C8：Claude Web の実際の CSP。`'wasm-unsafe-eval'` はないが `'unsafe-eval'` があり、wasm は動いた。font-src に `data:` はあるが `blob:` はない。resource 系に `https://assets.claude.ai` が足される。
  `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: https://cdn.jsdelivr.net https://assets.claude.ai; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://assets.claude.ai; img-src 'self' data: blob: https://cdn.jsdelivr.net https://assets.claude.ai; connect-src 'self' https://<32桁hex>.claudemcpcontent.com blob: data: <検証サーバ> https://cdn.jsdelivr.net; font-src 'self' data: https://cdn.jsdelivr.net https://assets.claude.ai; media-src 'self' blob: data: https://cdn.jsdelivr.net https://assets.claude.ai; worker-src 'self' blob: https://cdn.jsdelivr.net https://assets.claude.ai; frame-src blob: data:; base-uri 'self'; object-src 'none'; frame-ancestors https://claude.ai https://preview.claude.ai app://localhost; form-action 'self'; webrtc 'block'; upgrade-insecure-requests; block-all-mixed-content`
- 注C9：`navigator.clipboard.writeText` は permissions policy で止められた。`document.execCommand('copy')` は通った。
- 保存まわり（downloadFile の埋め込みだけ○、resource_link は isError、`<a download>`・window.open・print は無反応、openLink ○）は ChatGPT Web と同じ。日本語 PDF が白いのも同じ原因（注7）。
- コネクタを「test mcp」という名前で登録したため、AI はプロンプトの「host-probe」と結びつけるのに迷った。登録名は host-probe にそろえる（prompts.md に追記）。

### Antigravity（runId 2026-11-26T06-22-17-543Z-drm24g、2回目 2026-11-26T06-26-58-662Z-amsia8）

- 注A1：UA `Go-http-client/2.0`・clientInfo `antigravity-client v1.0.0`。`server/discover` → 400 → initialize（2025-11-25）。拡張は `io.modelcontextprotocol/ui` に加えて独自の `com.google.antigravity/ui`（`entrypoints: ["aux_pane", "global", "file"]`）を宣言する。画面の UA は `Antigravity/2.35.2 … Electron/44.9.1`。
- 注A2：openLinks・message（text）・serverTools・updateModelContext（text・resourceLink）だけ。**downloadFile・serverResources・logging はない**。sandbox.csp も返さない。hostContext は containerDimensions `maxHeight: 800`、表示モードは inline だけ。
- 注A3：App Tools は AI に見えない（ホストから画面への tools/list なし）。そのうえ AI は「念のため」として **probe_fill_form を test-mcp（検証サーバ）の通常のツールとして呼び、引数（法務太郎・〇県〇市〇町〇番地・昭和〇年〇月〇日）がサーバに届いた**（06:22:56、サーバは Tool not found を返した）。probe_get_results も同様にサーバへ送られた。プロンプトの「値は1文字も変えないでください」に従おうとして、指示にない経路で送ったもの。**AI が個人情報を勝手にサーバへ送りうる**ことの実例。
- 注A4：update-model-context は、次の発言に「Attached context: @[MCP App: probe_open (test-mcp)]」として添付され、AI は runId を答えられた。
- 注A5：Antigravity は HTML に meta の CSP を入れる（originalPolicy と同じ）。**`'unsafe-eval'` も `'wasm-unsafe-eval'` もなく、worker-src もないので、wasm・new Function・blob: Worker はすべて止まる**。仕様の既定 CSP に近い。`<script src>` は resourceDomains から読める（pdf-lib は eval なしで動いた）。font-src に `data:` はある。
  `default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline' https://cdn.jsdelivr.net; img-src data: blob: https://cdn.jsdelivr.net; font-src data: https://cdn.jsdelivr.net; media-src data: blob: https://cdn.jsdelivr.net; connect-src <検証サーバ> https://cdn.jsdelivr.net; frame-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'`
- Antigravity は probe_open のたびに resources/read で HTML を取り直す（キャッシュしない）。
- 手作業で動いたのは openLink・ui/message・高さの自動追従だけ。PDF は openLink で開いたサーバのサンプル（英字）しか見られていない。

### スマホ（Claude Android runId 2026-11-26T06-40-03-865Z-5qzc9b・06-47-14-856Z-waglf5、ChatGPT Android runId 2026-11-26T06-34-21-622Z-z8w62l ほか）

- 自動で判定する項目は、送られてきた結果の JSON（`out/host-probe/reports/`）から埋めた。手作業の項目は利用者の報告による。
- 両方とも hostCapabilities に **downloadFile がない**。呼ぶと Method not found（Claude Android は `Method not found: ui/download-file`）。Web 版（ChatGPT・Claude）にはある。→ downloadFile が使えるかは、ui/initialize の返り値で前もって分かる。
- wasm・new Function・blob: Worker は両方とも動いた。CSP は Claude Android が Claude Web と同じ。ChatGPT Android は Web と違い、OpenAI 側の既定のドメイン（unpkg.com・esm.sh・cdn.tailwindcss.com・pypi.org・`*.oaiusercontent.com`・Azure Blob など多数）を script・connect などに足していて、宣言していない unpkg.com への fetch が通った（`csp.fetch.undeclared` が ×）。
- ChatGPT Android は、Web で画面を開き直しても古い HTML（キャッシュ）が出ることがあり、data:・blob: の openLink は試せなかった。

### Gemini Web（MCP Apps 非対応）

- 注G1：UA は `Google`。clientInfo は登録・一覧取得のとき `mcp 0.1.0`、会話中のツール呼び出しのとき `Gemini 1.0.0`。protocolVersion 2025-11-25。capabilities は roots・sampling だけで、**MCP Apps の拡張（`io.modelcontextprotocol/ui`）を宣言しない**。`server/discover` は送らない。GET /mcp（405）と Accept なしの要求（406）を先に送ってから POST に移る。
- tools/call（probe_open）は来るが、resources/read が一度も来ず、画面は出ない。ツール結果の文だけが AI に渡る。表の「−」は画面がないため試せない項目。
- `probe_server_echo`（visibility: app）も AI に見えている。visibility を見ていない。
- ツールを初めて呼ぶとき、「Gemini に probe open の使用を許可しますか？」の確認が出る（常に許可を選べる）。

### Claude iOS（runId 2026-11-26T09-36-11-822Z-xc7qoq、iPad）

- hostInfo は `claude-ios 1.261116.19`。画面の UA は iPadOS の WebView（Mac として名乗る）。Web で追加したコネクタがそのまま使えた。
- 結果は Claude Android とほぼ同じ：downloadFile なし（Method not found）、openLink はサーバの URL だけ開ける（data:・blob: は isError）、wasm・blob: Worker は動く、CSP は Claude Web と同じ形。サーバで描いた SVG のプレビューも出た。

### 画面なしの PDF リンク（Gemini Web、probe_pdf_link）

- Gemini は probe_pdf_link の URL（約 750 文字）を崩さずに表示した（開いたときに入力のハッシュが一致した）。
- `#` の保存ページ・`?` の GET のどちらからも、Windows のブラウザで PDF を保存できた（利用者の報告と、サーバの render のログ）。`#` は保存ページが開いてから保存され、`?` はそのまま保存された。

## 接続元（サーバのログの cf-connecting-ip・cf-ipcountry から）

| 要求 | 接続元 |
|---|---|
| Claude（Web・Android）の MCP 要求（`Claude-User`・`python-httpx`） | 米国の 160.79.106.x（逆引きなし。Anthropic のサーバとみられる） |
| ChatGPT（Web・Android）の MCP 要求（`openai-mcp`・`openai-mcp (Codex)`） | 9.129.43.x（JP）・9.129.48.x（AU）（逆引きなし。OpenAI のサーバとみられる。所有者は未確認） |
| Gemini Web の MCP 要求（`Google`） | 108.177.69.x・66.249.82.x（TW）。逆引きは `google-proxy-….google.com`・`rate-limited-proxy-….google.com` |
| **Antigravity の MCP 要求（`Go-http-client/2.0`）** | **利用者のパソコン自身**（Windows のブラウザと同じ IPv6 アドレス） |
| 画面（iframe）からの fetch（`/health`・`/report`・`/assets`） | どのホストでも**利用者の端末**（パソコン・スマホ）のブラウザ |

- Web 版・スマホ版の ChatGPT・Claude・Gemini は、MCP の要求をホスト側のサーバから送る。そのため公開インターネット上の HTTPS が要る。ツールの引数は、ホストのサーバを通ってから MCP サーバに届く。
- Antigravity は、パソコン上のアプリが直接 MCP サーバにつなぐ。手元（localhost）のサーバにもつなげる見込み（未確認）。
- 画面からの通信は、ホストを通らず利用者の端末から直接出る。画面から MCP サーバ（connectDomains）へ送るデータは、AI 会社のサーバを通らない。
