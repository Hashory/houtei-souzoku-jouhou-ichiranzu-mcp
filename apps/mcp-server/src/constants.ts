// レイアウトの定数。長さは 0.1mm、文字サイズ・線の太さは 0.1pt（整数）。
// 値は公式記載例に合わせたもの（docs/official-style.md）。mm に直すと端数が出るものは 0.1mm に丸めた。

export const FONT_FAMILY = "Noto Serif CJK JP";

// ---- 用紙（A4 縦）と余白 ----
export const PAGE_WIDTH = 2100;
export const PAGE_HEIGHT = 2970;
export const MARGIN_TOP = 220;
export const MARGIN_LEFT = 200;
export const MARGIN_RIGHT = 200;
/** 下 5cm は認証文の欄。ここには何も描かない */
export const RESERVED_BOTTOM = 500;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
/** 描いてよい下端（用紙上端からの距離） */
export const DRAWABLE_BOTTOM = PAGE_HEIGHT - RESERVED_BOTTOM;

// ---- 文字 ----
export const FONT_SIZE = 105; // 10.5pt
/** 縮小の段階（10.5pt → 9.5pt → 8.5pt） */
export const FONT_SIZE_STEPS = [105, 95, 85] as const;
export const FONT_SIZE_TITLE = 140; // 14pt
/** 行送り（15pt = 5.29mm。公式 Excel の行高 15pt） */
export const LINE_PITCH = 53;
/** 行の上端 → 文字の縦中央（接続線の高さ）。font-size * 0.45 ≒ 1.7mm */
export const TEXT_MID_OFFSET = 17;
/** 表題の行の高さ（14pt ≒ 4.9mm） */
export const TITLE_HEIGHT = 49;
/** 表題 → 系図 */
export const TITLE_GAP = 140;

// ---- 線 ----
export const LINE_STROKE = 6; // 0.6pt（接続線・作成者欄の枠）
export const DOUBLE_STROKE = 5; // 0.5pt（婚姻二重線の各線）
export const DOUBLE_GAP = 6; // 1.8pt ≒ 0.635mm（二重線の中心間）

// ---- 配置寸法（系図の左上からの相対） ----
/** 被相続人 → 配偶者（二重線の長さ） */
export const COUPLE_GAP = 160;
/** 二重線の下端 → 配偶者の1行目の上端（0 だと字に食い込む） */
export const MARRIAGE_LINE_BOTTOM_GAP = 20;
/** 二重線の X 位置（左列の左端から） */
export const DOUBLE_LINE_X = 95;
/** 二重線 → 縦バス */
export const PARENT_TO_BUS = 580;
/** 縦バス → 子の文字 */
export const BUS_TO_CHILD = 100;
/** 「以下余白」の X（子の文字の左端から） */
export const YOHAKU_X = 140;
export const DIAGRAM_TO_YOHAKU = 100;
export const YOHAKU_TO_AUTHOR = 120;

/** 兄弟間の縦の間隔（子の人数で決める） */
export function siblingGap(n: number): number {
  return n <= 2 ? 260 : n === 3 ? 100 : 50;
}

/** 左列（被相続人・配偶者）の文字の最大幅：縦バスに 4mm 手前まで */
export const LEFT_COLUMN_MAX_WIDTH = DOUBLE_LINE_X + PARENT_TO_BUS - 40;
/** 子の列の文字の最大幅：右余白まで */
export const CHILD_COLUMN_MAX_WIDTH = CONTENT_WIDTH - (DOUBLE_LINE_X + PARENT_TO_BUS + BUS_TO_CHILD);
/** 住所を折り返すときの最大の行数 */
export const MAX_ADDRESS_LINES = 3;

// ---- 作成者欄 ----
export const AUTHOR_BOX_WIDTH = 1150;
export const AUTHOR_INSET_X = 50;
export const AUTHOR_INSET_Y = 35;
export const AUTHOR_COL1 = 180; // 「作成日：」「作成者：」の列
export const AUTHOR_COL2 = 120; // 「住所」「氏名」の列
export const AUTHOR_ROW_PITCH = 51;
/** 最後の行の上端 → 枠の下端 */
export const AUTHOR_BOTTOM_PAD = 63;

// ---- 文言 ----
export const APPLICANT_SUFFIX = "　　　　（申出人）";
export const LABEL_SEP = "　";
