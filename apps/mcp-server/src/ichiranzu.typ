// ============================================================================
// 法定相続情報一覧図 Typst テンプレート（描画専用）
//
// 配置 JSON（layout-types.ts）を受け取り、
// 指定された座標どおりに文字・線・作成者欄を描くだけ。
// - 配置の判断、自動折り返し、文字の自動縮小、並べ替え、ページの自動追加はしない
// - 外部パッケージ・外部ファイルに依存しない
//
// 入力：sys.inputs.layout に配置 JSON の文字列
// 単位：長さは 0.1mm、文字サイズ・線の太さは 0.1pt の整数
// ============================================================================

#if "layout" not in sys.inputs { panic("sys.inputs.layout（配置 JSON）が必要です") }
#let data = json(bytes(sys.inputs.layout))

#let mm10(v) = v * 0.1mm
#let pt10(v) = v * 0.1pt

#let page-w = data.page.width
#let page-h = data.page.height
#let drawable-bottom = page-h - data.page.reservedBottom

// 下 5cm（認証文の欄）に何かが入っていたら、レイアウト層のバグとして失敗させる
#let assert-above-reserved(y, what) = {
  if y > drawable-bottom {
    panic("認証文の欄（下 " + str(data.page.reservedBottom / 10) + "mm）に描画があります：" + what)
  }
}

#set document(date: none)
#set page(width: mm10(page-w), height: mm10(page-h), margin: 0pt)
#set text(font: data.font.family, lang: "ja", fallback: false, fill: black, cjk-latin-spacing: none)

// 1行の文字を左上 (x, y) に置く。折り返さないよう十分に広い箱に入れる
#let put-text(x, y, size, body) = place(
  top + left,
  dx: mm10(x),
  dy: mm10(y),
  block(width: mm10(page-w), text(size: pt10(size), body)),
)

#let seg(p1, p2, stroke) = place(
  top + left,
  line(start: (mm10(p1.at(0)), mm10(p1.at(1))), end: (mm10(p2.at(0)), mm10(p2.at(1))), stroke: stroke),
)

#let draw-edge(e) = {
  let stroke = pt10(e.stroke) + black
  for (i, p) in e.points.enumerate() {
    if i == 0 { continue }
    let a = e.points.at(i - 1)
    assert-above-reserved(calc.max(a.at(1), p.at(1)), "線")
    if e.style == "single" {
      seg(a, p, stroke)
    } else if e.style == "double" {
      // 軸に平行な線分だけを扱う（中心線から gap/2 ずつ両側にずらす）
      let h = e.gap / 2
      if a.at(0) == p.at(0) {
        seg((a.at(0) - h, a.at(1)), (p.at(0) - h, p.at(1)), stroke)
        seg((a.at(0) + h, a.at(1)), (p.at(0) + h, p.at(1)), stroke)
      } else if a.at(1) == p.at(1) {
        seg((a.at(0), a.at(1) - h), (p.at(0), p.at(1) - h), stroke)
        seg((a.at(0), a.at(1) + h), (p.at(0), p.at(1) + h), stroke)
      } else {
        panic("二重線は水平・垂直の線分だけに対応しています")
      }
    } else {
      panic("未対応の線種: " + e.style)
    }
  }
}

#let draw-box(b) = {
  assert-above-reserved(b.y + b.h, "枠 " + b.id)
  for (i, l) in b.lines.enumerate() {
    put-text(b.x, b.y + i * b.lineHeight, l.size, l.text)
  }
}

#let draw-author(a) = {
  assert-above-reserved(a.y + a.h, "作成者欄")
  place(top + left, dx: mm10(a.x), dy: mm10(a.y), rect(width: mm10(a.w), height: mm10(a.h), stroke: pt10(a.stroke) + black))
  for t in a.texts { put-text(t.x, t.y, t.size, t.text) }
}

#for (pi, pg) in data.pages.enumerate() {
  if pi > 0 { pagebreak() }
  put-text(pg.title.x, pg.title.y, pg.title.size, pg.title.text)
  for e in pg.edges { draw-edge(e) }
  for b in pg.boxes { draw-box(b) }
  for c in pg.connectors {
    assert-above-reserved(c.y, "接続記号")
    put-text(c.x, c.y, c.size, c.label)
  }
  if pg.authorBlock != none { draw-author(pg.authorBlock) }
}
