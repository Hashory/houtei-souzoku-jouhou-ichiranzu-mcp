# @brief-jetzt/wasm-typst 0.18.0 の再現ビルドの記録

npm に公開されている `@brief-jetzt/wasm-typst@0.18.0` が、upstream のソースから同じものとして作り直せるかを確かめた記録。ADR 0003 で、このパッケージを版固定で使う根拠の1つ。

## 結論

**作り直した版は、npm の 0.18.0 とバイト単位で同じだった。**

- 公開されている 8 ファイルが、すべて同じ（`report.txt`）。
- 作り直した版の tarball（9,656,419 バイト）が、registry の tarball と同じ。
  - sha1 `8de224d899f8864124689db4435b7c511df439d2`：registry の `dist.shasum` と一致。
  - sha512 `NmcXehPy5KuxkrzkyiByAvMp+ZgSHnsqOugPr2uye1B0+tfcpOYIprDmQpzidd/g93psu59wRD9wrvVFXuW3Dg==`：registry の `dist.integrity`、npm の provenance（SLSA）に記録された digest の両方と一致。
- 手元でも、Actions の成果物と registry から別に取った tarball を `cmp` で比べて、同じだった。

| ファイル | 大きさ | sha256 |
|---|---|---|
| `wasm_typst_bg.wasm` | 25,188,037 | `ec4da68d572aa8665cf80a7abfba5e1fbeba0566eeb5a41c999dff0907f53779` |
| `wasm_typst_bg.js` | 51,158 | `52a706a0791ed27ca3568ca6bd4a2340407ccc420b014892c22c22cc0ab73ae3` |
| `wasm_typst.js` | 439 | `b12e7668c098a1507f43a9a4fd939900a82d85878be4f26c3ece729cdfcb19de` |
| `wasm_typst.d.ts` | 10,190 | `2b8db7078bf0792ee1c19f4b42ec76c3e5239993b0ecd563cb77feed55539169` |
| `typst.mjs` | 4,492 | `074c4ac5ec2ed626d2f131b5e54c0307045acd85b89acff5027a65f5d043cbd5` |
| `typst.d.mts` | 7,638 | `c733efc7b1ae12c88513c3f29a5a99b144539288275206187b14871cc65c393f` |
| `package.json` | 579 | `02665b07ed13a264265bb6ea27932eccfda69d6c85dea8bc076746dcc6124471` |
| `README.md` | 3,421 | `501cc05876c251004615b9536ca9f983a0d29941d08d987e4b1e028a13d19f57` |

npm 版は、本体のテンプレートで描いた PDF・SVG が今の CLI（ネイティブ版 Typst 0.15.1）とバイト一致している（`docs/research/server-render-hosting-2026-11-26.md`）。作り直した版も同じバイト列なので、同じ出力になる。

## 確かめたもの

- npm：`@brief-jetzt/wasm-typst@0.18.0`
- ソース：https://github.com/brief-jetzt/wasm-typst のタグ v0.18.0（コミット `428371bae6b98af58ce63c0a86754be77c95749c`）。npm の gitHead と provenance で確かめた。
- 公開した upstream の run（provenance に記録）：https://github.com/brief-jetzt/wasm-typst/actions/runs/38930840466 （`CD.yaml@refs/tags/v0.18.0`）

## やり方

1. upstream を利用者の GitHub アカウントに fork し、タグ v0.18.0 の上にブランチ `verify-repro-0.18.0` を作った。
2. そのブランチに、`verify-repro.yaml`（`.github/workflows/` に置く）と `compare.py`（`.github/verify-repro/` に置く）を足した。どちらもこのディレクトリに写してある。
   - `verify-repro.yaml`：upstream の CD.yaml と同じ手順でビルドする。npm への公開だけは外してある。そのうえで npm から 0.18.0 を取り、ファイルごと・tarball ごとに比べる。
   - `compare.py`：2つのパッケージを比べる。違う .wasm はセクションごとに、テキストは差分を出す。
3. upstream の CD.yaml は、ランナー・Rust・Node を毎回最新で取ってくる。そこで、公開時の run のログから当時の版を読み取り、同じ版に固定した。

| 道具 | 版 |
|---|---|
| ランナー | ubuntu-24.04（公開時のイメージ 20261012.334.1。検証では 20261122.23.1 で、結果は変わらなかった） |
| rustc・cargo | 1.99.1（58cf8f9c3 2026-10-13、LLVM 23.1.1）。検証した時点の stable は 1.100.0 だった |
| Node・npm | 26.12.0・11.20.0 |
| アクション | checkout `3d3c42e`（v7.0.1）、setup-rust-toolchain `ecabd13`（v2.0.0）、setup-node `949feb2`（v7.1.0） |
| lockfile などで決まるもの | wasm-pack 0.15.0、wasm-bindgen CLI 0.2.129、binaryen version_117（wasm-pack が取ってくる）、tsdown 0.23.0、rolldown 1.2.11、typescript 7.0.2 |

公開された wasm の producers セクション（rustc 1.99.1、walrus 0.27.2、wasm-bindgen 0.2.129）とも合っていた。

## 実行の記録

- fork の run 45876793532（ブランチ `verify-repro-0.18.0`、コミット `23a1a3b`、2026-11-26 18:32〜18:39 UTC、成功）。
- 比べた結果の全文は `report.txt`。
- fork は検証のあとで消したので、run と成果物は GitHub 上にはもうない。

## 作り直すとき（版を上げるとき）の注意

- upstream の CD.yaml を今そのまま走らせても、同じ版の道具ではビルドされない。作り直すには、公開時の run のログに出ている道具の版が要る。
- そのログは GitHub の保持期間（既定 90 日）が過ぎると消える。版を上げるときは、そのときに作り直して一致を確かめ、道具の版をこのような記録に残す。
- ログが消えたあとは、wasm の producers セクションと npm のメタデータ（`_nodeVersion`・`_npmVersion`）から辿る。
- fork にブランチを push すると、upstream の CI.yaml（どのブランチへの push でも走る）も動く。fork 側の CI ワークフローは無効にしておく。
- ビルド時のパス（`/home/runner/work/wasm-typst/wasm-typst`）は公開時と同じだった。fork の名前を変えると結果が変わるかもしれない（試していない）。
