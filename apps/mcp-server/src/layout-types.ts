// 配置スキーマ（JS レイアウト層 → Typst テンプレートの中間形式）の TypeScript 型。
//
// 単位の約束：
// - 長さ・座標はすべて 0.1mm 単位の整数。原点は用紙の左上（余白を含まない絶対座標）。
// - 文字サイズ・線の太さは 0.1pt 単位の整数。
// - 文字の y は「行の上端」。Typst の既定（top-edge: cap-height）で置いたときの上端に当たる。

type Point = [number, number];

export interface TextLine {
  text: string;
  /** 文字サイズ（0.1pt） */
  size: number;
}

export interface PositionedText extends TextLine {
  x: number;
  y: number;
}

export interface LayoutBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 行送り（0.1mm）。i 行目は y + i * lineHeight に置く */
  lineHeight: number;
  lines: TextLine[];
  frame: "none";
}

export interface LayoutEdge {
  kind: "marriage" | "descent";
  /** 折れ線の頂点。二重線の場合は中心線 */
  points: Point[];
  style: "single" | "double";
  /** 線の太さ（0.1pt）。二重線では各線の太さ */
  stroke: number;
  /** 二重線の2本の中心間の距離（0.1mm）。single では 0 */
  gap: number;
}

interface LayoutConnector {
  symbol: string;
  direction: "in" | "out";
  label: string;
  /** 文字サイズ（0.1pt） */
  size: number;
  x: number;
  y: number;
}

export interface AuthorBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 枠線の太さ（0.1pt） */
  stroke: number;
  texts: PositionedText[];
}

interface LayoutPage {
  index: number;
  total: number;
  title: PositionedText;
  boxes: LayoutBox[];
  edges: LayoutEdge[];
  connectors: LayoutConnector[];
  authorBlock: AuthorBlock | null;
}

export interface LayoutDocument {
  font: { family: string };
  page: {
    width: number;
    height: number;
    reservedBottom: number;
    margin: { top: number; left: number; right: number };
  };
  pages: LayoutPage[];
}
