---
status: accepted
---

# 書体は明朝。フォントは Noto Serif CJK JP を丸ごと同梱し、CLI とサーバで同じファイルを使う

一覧図の書体は明朝にし、フォントは Noto Serif CJK JP を使う。見た範囲の公式記載例（Excel・PNG）はゴシックだと分かったうえで、明朝に決めた（`docs/official-style.md`）。テンプレートとレイアウト層は、すでに Noto Serif CJK JP を前提に作ってあり、`docs/official-style.md` の採寸も同じフォントで確かめてある。ライセンスは OFL で、同梱と PDF への埋め込みができる。

フォントファイルはサブセットにせず、丸ごと同梱する。人名に出る異体字の欠けを防ぐためで、JIS X 0208 のサブセットでは 髙・﨑・𠮷 が欠けた。PDF に埋め込むときは、Typst が使った字だけに絞るので、PDF は小さいまま（例示データで 17 KB）。

CLI とサーバでは、同じフォントファイルを使う。wasm 版の Typst と CLI の PDF がバイト一致したのは、同じファイルを渡したときだった。同じ Noto の明朝でも、OS の TTC と日本語だけの OTF では、PDF のバイト列が変わる。

## Considered Options

- **ゴシック（公式記載例に合わせる）**：見た目は公式例に近い。ただし、明朝で作ってあるテンプレートと採寸をやり直すことになる。
- **日本語だけの Noto Serif JP（SubsetOTF、6.2 MB）**：軽く、髙・﨑・𠮷 も入っている。ただし、ファミリー名が "Noto Serif JP" でテンプレートの指定と違ううえ、今の CLI（OS の TTC）とは PDF のバイト列が変わる。

## Consequences

- 今の CLI は OS に入っているフォントを使っていて、同梱はまだしていない。CLI もサーバと同じファイルを同梱する形に変える。
- どのファイル（OS と同じ TTC か、日本語の地域版 OTF か）にするかは実装時に決め、版とハッシュを記録する。どれを選んでも、ファミリー名はテンプレートの "Noto Serif CJK JP" と合わせる。
- OS の TTC（26 MB）を使うと、Node 上の wasm で最大メモリが約 290 MB になった（`docs/research/server-render-hosting-2026-11-26.md`）。Cloud Run の既定のメモリには収まる。
