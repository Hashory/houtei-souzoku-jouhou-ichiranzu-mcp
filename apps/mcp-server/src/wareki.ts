// ISO 8601 の暦日 → 和暦・算用数字の表記（例：昭和20年3月4日）。
// 改暦（明治6年 = 1873-01-01）より前の日付は旧暦との対応が要るので扱わない。

import { compareIsoDate, parseIsoDate } from "./dates.ts";

interface Era {
  name: string;
  /** 元年の初日（新暦） */
  start: string;
  startYear: number;
}

// 新しい順。境界日はその元号の初日。
const ERAS: Era[] = [
  { name: "令和", start: "2019-05-01", startYear: 2019 },
  { name: "平成", start: "1989-01-08", startYear: 1989 },
  { name: "昭和", start: "1926-12-25", startYear: 1926 },
  { name: "大正", start: "1912-07-30", startYear: 1912 },
  { name: "明治", start: "1873-01-01", startYear: 1868 },
];

export class WarekiError extends Error {}

export function toWareki(iso: string): string {
  const ymd = parseIsoDate(iso);
  if (!ymd) throw new WarekiError(`invalid date: ${iso}`);
  const era = ERAS.find((e) => compareIsoDate(iso, e.start) >= 0);
  if (!era) throw new WarekiError(`date before 1873-01-01 is not supported: ${iso}`);
  const n = ymd.year - era.startYear + 1;
  const year = n === 1 ? "元" : String(n);
  return `${era.name}${year}年${ymd.month}月${ymd.day}日`;
}
