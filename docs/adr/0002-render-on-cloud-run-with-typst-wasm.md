---
status: accepted
---

# 一覧図の PDF とプレビューは、公開サーバ（Cloud Run）の Node で Typst の wasm を動かして作る

本体は、公開 HTTPS の MCP サーバ1つ（Google Cloud Run、Node）で、Typst の wasm（無改変の 0.15.1）を動かして一覧図の PDF とプレビュー（SVG）を作る。画面（MCP App の iframe）はプレビューを表示し、保存口を出すだけにする。host-probe の実機確認で、画面の中の wasm は Antigravity で止められ、画面が公開するツール（App Tools）はどのホストでも AI から使えず、openLink で開けるのはサーバの URL だけだった。全ホストで同じ経路にできるのは、サーバで描く形だけだった（`docs/research/host-probe/results.md`）。ADR 0001 を置き換える。

- **保存口**：downloadFile が使えればそれで、使えなければ openLink で保存ページを開く。→ ADR 0005
- **個人情報**：サーバを通るが、残さない。→ ADR 0004
- **書体とフォント**：明朝の Noto Serif CJK JP を丸ごと同梱し、CLI と共有する。→ ADR 0006
- **使う wasm と動かし方**：ADR 0003。
- **wasm にする理由**：Buildpacks で載せられる（Dockerfile もネイティブのバイナリも要らない）こと、Typst に任意のコードを実行される脆弱性があっても wasm のほうが外へ突破されにくいこと。wasm 版は、同じフォントファイルを渡せば CLI（ネイティブ版）と PDF・SVG がバイト一致した（`docs/research/server-render-hosting-2026-11-26.md`）。

## Considered Options

- **画面（iframe）の中で wasm の Typst を動かす**（ADR 0001 の第一希望、依頼時の構成）：ChatGPT・Claude（Web・スマホ）では動いたが、Antigravity が CSP で wasm・eval・blob: の Worker を止める。wasm（24 MB）とフォントを毎回スマホに読ませる重さもある。
- **手元の MCP サーバで描く**（ADR 0001）：ChatGPT・Claude・Gemini は各社のサーバから MCP サーバにつないでくるので、Web 版とスマホには届かない。
- **画面の中で pure JS（pdf-lib＋fontkit）で PDF を作る**：CJK フォントのサブセットで日本語が白くなった。静的な TTF を丸ごと埋め込めば出るが、PDF が数 MB になる。
- **Cloudflare Workers で wasm を動かす**：Free は CPU 10 ms で描けない。Paid は月 5 ドルかかり、メモリ 128 MB もぎりぎり。
- **Cloud Run でネイティブ版の Typst を動かす**：CLI と同じものだが、Buildpacks が使えずイメージにバイナリを抱える。脆弱性があったときに wasm ほど閉じ込められない。

## Consequences

- 依頼時の「サーバは描画しない」は取り下げる。サーバは描くが、保存はしない（状態を持たない）。
- 画面はホストごとの差を吸収する。Antigravity は inline だけで高さ 800px まで。Claude と ChatGPT（スマホ）は画面の HTML をキャッシュするので、ui:// の URI に版を入れる。update-model-context は Claude で AI に届かなかったので、AI に伝えたいことはツールの結果か ui/message で渡す。
- まだ確かめていない：Cloud Run 上でのコンテナ自体の起動時間、Cloud Run の無料枠。
