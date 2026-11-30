// 文字の幅の数え方と、行分け・縮小。
// フォントのメトリクスは使わず、文字の種類ごとの固定幅（全角 1・半角 0.6）で決定的に数える。
// 計算はすべて整数（1/10 字単位と、0.1pt・0.1mm 単位）。

/** 半角として数える文字か（ASCII・Latin-1・半角カナ） */
function isHalfWidth(cp: number): boolean {
  return cp < 0x100 || (cp >= 0xff61 && cp <= 0xff9f);
}

/**
 * 文字列の幅（1/10 字単位。全角 = 10、半角 = 6）。
 * Noto Serif CJK JP の数字は実測 0.557em あり、半角を 0.5 で数えると実際の幅を下回る（枠からはみ出す）ので、
 * 崩れない側に倒して 0.6 で数える。
 */
const FULL_WIDTH_UNITS = 10;
const HALF_WIDTH_UNITS = 6;

function widthUnits(s: string): number {
  let n = 0;
  for (const ch of s) n += isHalfWidth(ch.codePointAt(0)!) ? HALF_WIDTH_UNITS : FULL_WIDTH_UNITS;
  return n;
}

/** 文字列の幅（0.1mm、切り上げ）。size は 0.1pt。1pt = 0.352778mm */
export function textWidth(s: string, size: number): number {
  const num = widthUnits(s) * size * 352778;
  const den = FULL_WIDTH_UNITS * 1_000_000;
  return Math.floor((num + den - 1) / den);
}

/** 空白を除く（全角・半角） */
export function stripSpaces(s: string): string {
  return s.replace(/[ 　]/g, "");
}

/** 氏名の文字間に全角スペースを入れる（法務太郎 → 法　務　太　郎）。公式記載例に合わせる */
export function spacedName(name: string): string {
  return [...stripSpaces(name)].join("　");
}

/** 続柄を全角括弧で囲む（長男 → （長男）） */
export function bracketed(label: string): string {
  return `（${label.replace(/[（）()]/g, "")}）`;
}

// 住所を折り返すときに、直後で改行してよい文字（区切りのよい位置）
const ADDRESS_BREAK_AFTER = new Set("都道府県市区町村郡目丁番地号　 -－ー");

/**
 * 住所などを、幅 maxWidth（0.1mm）に収まるよう行分けする。
 * 区切りのよい位置を優先し、見つからなければ上限の位置で切る。
 * firstPrefix は1行目の前に付く文字列（「住所　」など）、restPrefix は2行目以降の字下げ。
 */
export function wrapText(text: string, size: number, maxWidth: number, firstPrefix = "", restPrefix = ""): string[] {
  const chars = [...text];
  const lines: string[] = [];
  let start = 0;
  while (start < chars.length) {
    const prefix = lines.length === 0 ? firstPrefix : restPrefix;
    // この行に入る最大の文字数を数える
    let end = start;
    while (end < chars.length && textWidth(prefix + chars.slice(start, end + 1).join(""), size) <= maxWidth) {
      end++;
    }
    if (end === start) end = start + 1; // 1文字も入らない場合でも進める（呼び出し側で幅を検査する）
    if (end < chars.length) {
      // 区切りのよい位置まで戻る（行の半分より前には戻らない）
      for (let k = end; k > start + Math.max(1, Math.floor((end - start) / 2)); k--) {
        if (ADDRESS_BREAK_AFTER.has(chars[k - 1]!)) {
          end = k;
          break;
        }
      }
    }
    lines.push(prefix + chars.slice(start, end).join(""));
    start = end;
  }
  if (lines.length === 0) lines.push(firstPrefix);
  return lines;
}
