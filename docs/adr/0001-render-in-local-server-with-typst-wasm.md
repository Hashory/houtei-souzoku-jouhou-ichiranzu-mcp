---
status: superseded by ADR-0002
---

# v0.1 は手元の MCP サーバ内で Typst の wasm を使って描画する

v0.1 の対象はデスクトップの AI アプリ（Claude Desktop・Codex・Antigravity）なので、MCP サーバを利用者の手元で動かせる。そこで一覧図の PDF は、手元のサーバ内で Typst の wasm を Node 上で動かして作る。家族の情報は手元から出ず、typst 本体を別に入れる必要もない。

## Considered Options

- **MCP App の iframe 内（ブラウザ）で描画**：本来の第一希望（サーバは静的アセットの配信だけ）。ただし MCP Apps の CSP に `wasm-unsafe-eval` がなく、iframe 内で wasm をコンパイルできない見込み（許可を求める ext-apps#605・#667 は未マージ）。ホストが許すようになったら切り替える。
- **ネイティブの typst バイナリを呼ぶ**（今の CLI の方式）：利用者の環境ごとにバイナリを配る必要があり、ブラウザや Workers へ同じエンジンを持っていけない。
- **リモートサーバ（Cloudflare Workers 等）で描画**：Web 版（v0.2 以降）で検討する。デスクトップ向けでは個人情報を外に出す理由がない。

## Consequences

- wasm 版の Typst は無改変の 0.15.1 を使うもの（@brief-jetzt/wasm-typst など）を優先し、ネイティブ CLI との PDF のバイト一致を実装時に確かめる。
- iframe 内描画に切り替えるときも、エンジンとテンプレートはそのまま使える。
