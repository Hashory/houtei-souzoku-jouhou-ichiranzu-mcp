// ISO 8601 暦日（YYYY-MM-DD）の判定と比較。タイムゾーン・現在時刻に依存しない。

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

interface YMD {
  year: number;
  month: number;
  day: number;
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const table = [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return table[month - 1] ?? 0;
}

/** 実在する暦日なら {year, month, day}、そうでなければ null */
export function parseIsoDate(s: string): YMD | null {
  const m = ISO_DATE.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }
  return { year, month, day };
}

/** YYYY-MM-DD どうしの比較（文字列比較で正しく順序づく） */
export function compareIsoDate(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
