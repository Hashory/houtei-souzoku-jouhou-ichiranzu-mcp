---
status: accepted
---

# PDF の保存は downloadFile、使えなければ openLink で開く保存ページ（入力は URL の # の後ろ）

PDF の保存口は、ホストに合わせて画面が選ぶ。ホストが downloadFile に対応していれば、サーバで作った PDF を埋め込んで downloadFile で渡す。対応しているかは ui/initialize の hostCapabilities で分かる。対応していなければ、openLink で自前の保存ページを開く。画面が出ないホスト（Gemini など）には、同じ保存ページへのリンクをツールの結果で返す。

保存ページへは、入力を URL の `#` の後ろに入れて渡す。ページの JS がそれをサーバへ POST し、返ってきた PDF を保存させる。

host-probe の実機確認（`docs/research/host-probe/results.md`）では、次のとおりだった。

- downloadFile（PDF を埋め込む形）が使えたのは ChatGPT Web と Claude Web だけ。
  - Android・iOS のアプリと Antigravity は downloadFile を持っていない。
  - URL を渡す形（resource_link）は、どのホストでも動かなかった。
- openLink で開けたのは https の URL だけ。画面で作った PDF の data: URL・blob: URL は、どのホストでも開けなかった。
- 画面の中の `<a download>`・`window.open`・`window.print` は、どのホストでも何も起きなかった。
- Gemini Web は約 750 文字の保存ページの URL を崩さずに表示し、そこから保存できた。

## Considered Options

- **入力を URL の `?` に入れて、GET で直接 PDF を返す**：保存はできた。ただし入力が要求そのものに載り、アクセスログや途中の機器に残りうる（ADR 0004）。
- **サーバが PDF を一時的に置き、短い URL で渡す**：URL は短くなる。ただし、個人情報入りの PDF をサーバが持つことになり、状態も持つ。
- **画面の中で `<a download>` や印刷を使う**：どのホストでも動かなかった。

## Consequences

- 入力は deflate-raw で圧縮して base64url にし、JSON の SHA-256 の先頭 16 桁を添える。URL が途中で崩れたら、保存ページが「崩れた」と伝えられる。圧縮しただけで暗号化はしていないので、URL を知っている人は中身を読める。
- 保存ページを挟むので、案内・保存し直し・スマホの共有ボタン・エラーの説明を日本語で出せる。
- `#` の URL も、利用者の端末のブラウザの履歴には残る。
- URL の長さは家族の人数とともに伸びる（例示データの 1.5 KB の入力で約 750 文字）。ホストや AI が崩さずに扱える上限は確かめていない。
