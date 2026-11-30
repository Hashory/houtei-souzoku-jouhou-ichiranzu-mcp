import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import type { InputDocument } from "../src/input.ts";
import { layoutDocument, serializeLayout } from "../src/layout.ts";

const loadInput = (name: string): InputDocument =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8")) as InputDocument;
const golden = (name: string): string => readFileSync(new URL(`golden/${name}`, import.meta.url), "utf8");

describe("ゴールデン（配偶者＋子）", () => {
  test("basic.json の配置 JSON が tests/golden/basic.layout.json と一致する", () => {
    expect(serializeLayout(layoutDocument(loadInput("basic.json")))).toBe(golden("basic.layout.json"));
  });
});

describe("決定性", () => {
  test("同じ入力から2回レイアウトして、配置 JSON がバイト一致する", () => {
    const a = serializeLayout(layoutDocument(loadInput("basic.json")));
    const b = serializeLayout(layoutDocument(loadInput("basic.json")));
    expect(Buffer.from(b).equals(Buffer.from(a))).toBe(true);
  });

  test("同じ入力オブジェクトを2回渡しても、結果が一致し入力を書き換えない", () => {
    const input = loadInput("basic.json");
    const before = JSON.stringify(input);
    const a = serializeLayout(layoutDocument(input));
    const b = serializeLayout(layoutDocument(input));
    expect(b).toBe(a);
    expect(JSON.stringify(input)).toBe(before);
  });
});
