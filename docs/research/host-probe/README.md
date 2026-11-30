# host-probe：MCP Apps のホスト対応を実機で確かめる

本体の構成案（描画は画面＝iframe の中、サーバは HTML とツール定義を配るだけ、個人情報は App Tools で画面に直接渡す）が、各ホストで成り立つかを確かめるための検証用 MCP サーバ。コードは `tools/host-probe/` にあったが、検証が済んだので消した（git の履歴に残っている）。この文書は記録として残す。

- [registration.md](registration.md)：アプリごとの登録手順（出典つき）
- [prompts.md](prompts.md)：順に貼れば検証が進むプロンプト
- [results.md](results.md)：結果の記録表（ホスト × 検証項目）

## 起動と停止

```sh
cd tools/host-probe
./scripts/start.sh          # サーバ＋Cloudflare Quick Tunnel。表示された「公開 URL」を各アプリに登録する
./scripts/start.sh --local  # サーバだけ（http://127.0.0.1:8787/mcp）
# 止める：Ctrl+C（サーバとトンネルが両方止まる）
```

- Quick Tunnel の URL（`https://<ランダム>.trycloudflare.com/mcp`）は**起動のたびに変わる**。変わったら各アプリで登録し直す。今の URL は `out/host-probe/public-url.txt` にも書かれる。
- 既存の cloudflared（root の `cloudflared.service`、T3 Code が起動したトンネル）には触れない。Quick Tunnel は別プロセスで、止めれば消える。
- 常駐させたいときだけ `tools/host-probe/systemd/host-probe.service` を `~/.config/systemd/user/` に置いて `systemctl --user start host-probe`（雛形。既定では入れていない）。
- 認証はない。止めている間は誰もつなげない。検証が終わったら止める。

## 何が起きるか

1. AI が `probe_open`（引数 `note`）を呼ぶ → ホストが `ui://host-probe/probe.html` を iframe で開く。
2. 画面が読み込まれると自動の検証が順に走り、表に OK / NG / 記録 / 待ち が出る。
3. 画面が公開する App Tools（`probe_fill_form`・`probe_get_results`）を AI に呼ばせる。サーバには届かないはず。
4. 画面上の「手で試す操作」のボタン（PDF 保存・ui/message・表示モードなど）を押し、表の「できた／できなかった」を押す。
5. 結果は次の3通りで集まる。
   - 画面が自動で `/report` へ POST（connectDomains が効いていれば）→ `out/host-probe/reports/<runId>.json`
   - 「結果を JSON でコピー」ボタン
   - AI に `probe_get_results` を呼ばせる（要約だけ）

## 宣言している CSP（`_meta.ui.csp`）

| 項目 | 値 | ねらい |
|---|---|---|
| connectDomains | 検証サーバ自身の公開オリジン、`https://cdn.jsdelivr.net` | `/health`・`/report` への fetch、フォントのバイト列の fetch |
| resourceDomains | `https://cdn.jsdelivr.net` | `@font-face`、pdf-lib・fontkit の `<script src>`（SRI つき） |

検証サーバ自身は resourceDomains に**入れていない**。「connectDomains だけのオリジンからの `@font-face` は止められる」（仕様どおり）かを見るため。宣言していない `https://unpkg.com` への fetch は止められるはず。

`_meta.ui.domain` は付けていない（Claude はサーバ URL の SHA-256 から作る形式、ChatGPT は提出時に必須。どちらも開発中は省略可）。ホストが付けなかった場合の挙動を見るため。

## サーバのログ

- `out/host-probe/requests.jsonl`：受けた HTTP 要求すべて（時刻、User-Agent・Cloudflare のヘッダ、JSON-RPC のメソッド・ツール名・引数、`initialize` の clientInfo と capabilities）
- まとめて見る：`node tools/host-probe/src/log-summary.ts [--since 2026-11-26T05:00]`
  - User-Agent ごとに、届いた要求と、App Tools がサーバに届いていないかを出す

`out/` は git 管理外。ログには接続元の IP（ホスト側のサーバの IP）が入る。

## 検証項目と画面の項目 ID

| # | 項目 | 画面の ID |
|---|---|---|
| 1 | あいさつの中身 | `init.result`（ホストから届いた生の返り値）、`init.env`（origin・UA・meta の CSP） |
| 2 | ツールの入力・結果 | `tool.input`、`tool.result` |
| 3 | wasm・eval | `wasm.compile`、`wasm.instantiate`、`eval.newFunction`、`worker.blob`（blob: の Worker で wasm） |
| 3' | 実際の CSP | CSP 違反があれば `cspViolations[].originalPolicy` にホストの CSP がそのまま出る |
| 4 | CSP とアセット | `csp.fetch.self`、`csp.fetch.cdn`、`csp.fetch.undeclared`、`csp.fontface.cdn`、`csp.fontface.connectOnly`、`csp.script.cdn` |
| 5 | 日本語フォント | `font.arraybuffer`、`font.blobUrl`、`font.canvas`（字ごとの幅と欠け） |
| 6 | PDF | `pdf.ascii`、`pdf.ja`（pdf-lib＋fontkit で日本語を埋め込み）、`save.*`（保存方法ごと。`save.openLinkData`・`save.openLinkBlob` は画面で作った PDF をサーバに置かずに openLink で開けるか） |
| 7 | App Tools | `apptool.fill`、`apptool.results`（＋サーバのログ） |
| 8 | 画面→サーバ | `server.callTool` |
| 9 | 画面→AI | `model.updateContext`、`model.message` |
| 10 | 表示 | `display.initial`、`display.fullscreen`・`pip`・`inline`、`display.grow`、`display.contextChanged` |
| 11 | 保存領域 | `storage.local`、`storage.session`、`storage.idb`、`storage.cookie` |
| 12 | サーバで描く形 | `render.svg`（サーバで描いた SVG を表示）、`render.downloadFile`、`render.openLinkFragment`（# の保存ページ）、`render.openLinkQuery`（? の GET） |

## サーバで描く形の検証（12.）

本体の候補「PDF もプレビューもサーバで作り、画面は表示と保存口だけ」を確かめるための仕組み。描画は本体の描画関数（`apps/mcp-server/src/render.ts`、Typst の wasm）をそのまま呼ぶ。例示データは `examples/basic.json`。

| 入口 | 中身 |
|---|---|
| `POST /render?format=pdf\|svg` | 本文の入力（JSON、または下の符号化文字列）から PDF・SVG（1ページ目）を作る。本文はログに残さない（長さだけ） |
| `GET /save#d=…&h=…` | 保存ページ。`#` の後ろの入力を JS が読み、`/render` に送って PDF を保存させる。`#` 以降はブラウザがサーバへ送らないので、アクセスログに入力が残らない |
| `GET /pdf?d=…&h=…` | GET だけで PDF を返す（比べ用）。入力が URL のクエリに入るので、本番ではアクセスログ・ブラウザの履歴に残る |
| ツール `probe_pdf_link`（引数 `{"example": "basic"}`） | 画面が出ないホスト向け。上の2つの URL を文で返す |

- 入力の符号化：`z1.` ＋ base64url(deflate-raw(JSON))。`h` は JSON の SHA-256 の先頭 16 桁で、URL が途中で崩れたら「ハッシュが合いません」になる（`src/payload.ts`）。例示データ（1.5KB）で URL は約 750 文字。
- `examples/daishu.json`（代襲）は、今のレイアウト層が未対応（L-01）で描けないので使っていない。

## ローカルでの確認（ext-apps の basic-host v2.1.0、headless Chromium）

basic-host は CSP が緩い（`unsafe-eval`・`blob:` を許す）ので、wasm などの可否はホストの実機でしか分からない。ここでは「画面と検証の仕組みが動く」ことだけを確かめた。

- 動いた：接続、tool-input・tool-result、wasm、new Function、blob Worker、`/health`・jsDelivr への fetch、unpkg への fetch が止められる（違反イベントで originalPolicy も取れた）、`@font-face`（CDN・blob:）、connectDomains だけのオリジンからの `@font-face` が止められる、pdf-lib・fontkit の読み込み、日本語 PDF の作成、canvas で「法務太郎 髙﨑𠮷 〇県〇市」の欠けなし、App Tools 2つ（ホストから呼び、サーバのログに出ないことを確認）、callServerTool、update-model-context、表示モードの変更、保存領域4つ、`/report` への POST。公開 URL 経由でも同じ。
- basic-host では確かめられない：`app.downloadFile`（basic-host が未対応で Method not found）、実際の保存・印刷・ui/message への AI の返事。
