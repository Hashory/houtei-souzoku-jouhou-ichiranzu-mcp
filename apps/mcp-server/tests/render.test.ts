import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import { makeIchiranzu } from "../src/render.ts";

const load = (name: string): unknown => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

describe("描画（Typst wasm）", () => {
  test("basic.json から PDF と SVG ができ、2回描いても PDF がバイト一致する", async () => {
    const a = await makeIchiranzu(load("basic.json"), "2026-11-30");
    const b = await makeIchiranzu(load("basic.json"), "2026-11-30");
    if (a.status !== "ok" || b.status !== "ok") throw new Error(`not ok: ${a.status} / ${b.status}`);
    expect(Buffer.from(a.pdf.subarray(0, 5)).toString()).toBe("%PDF-");
    expect(a.svg.startsWith("<svg")).toBe(true);
    expect(Buffer.from(b.pdf).equals(Buffer.from(a.pdf))).toBe(true);
  });

  test("未確定の項目があると描かずに pending を返す", async () => {
    const d = load("basic.json") as { document: { createdDate: unknown } };
    d.document.createdDate = { pending: true, reason: "later" };
    const r = await makeIchiranzu(d);
    expect(r.status).toBe("pending");
    expect(r.issues[0]?.code).toBe("V-P01");
  });

  test("対応外の家族構成（代襲）は描かずに L-01 を返す", async () => {
    const r = await makeIchiranzu(load("daishu.json"), "2026-11-30");
    expect(r.status).toBe("error");
    expect(r.issues[0]?.code).toBe("L-01");
  });
});
