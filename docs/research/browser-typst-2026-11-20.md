# ブラウザ（wasm）での Typst 描画（2026-11-20 調査）

- 最大の壁は MCP Apps の CSP：仕様の script-src に `'wasm-unsafe-eval'` がなく、iframe 内で wasm をコンパイルできない。許可を求める issue ext-apps#605・PR#667 は未マージ。実ホストで許されるかは未確認（VS Code では動かない報告あり）。
- ライブラリ（PDF 出力可）：
  - typst.ts 0.8.0-rc4（2026-11-09、Typst 0.15.1 のフォーク版、wasm br 7.7MB）
  - @brief-jetzt/wasm-typst 0.18.0（無改変の 0.15.1、gzip 9.5MB）：CLI とバイト一致の可能性が最も高い（未検証）
  - typst-wasm 1.0.0（0.15.0）
- テンプレート ichiranzu.typ は wasm 非対応の機能を使っていない。
- フォント：WOFF/WOFF2 不可（TTF/OTF のみ）。Noto Sans CJK JP OTF 16.5MB、JIS X 0208 サブセット 4.3MB（br 3.1MB）だが 髙・﨑・𠮷 が欠ける → 静的 JIS サブセットは人名で危険。文書ごとのサブセットはブラウザ内では別ツールが要る。ライセンスは OFL（サブセット・埋め込み・同梱可）。
- メモリ：typst.ts は evictCache しないと増え続ける（#895）。
- 未確認：CLI と wasm の PDF バイト一致、iframe でのキャッシュ保持、低スペック端末の速度。
- 調査時のダウンロード・試作サブセットは会話の scratchpad（揮発）にある。
