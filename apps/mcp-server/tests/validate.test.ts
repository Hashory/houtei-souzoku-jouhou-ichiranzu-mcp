import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import type { InputDocument } from "../src/input.ts";
import { validateInput } from "../src/validate.ts";

const load = (name: string): InputDocument =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8")) as InputDocument;

/** basic.json を複製して一部だけ変える */
function variant(mutate: (d: InputDocument) => void): InputDocument {
  const d = load("basic.json");
  mutate(d);
  return d;
}

const codes = (d: unknown, today?: string) => validateInput(d, { today }).issues.map((i) => i.code);

describe("正常系", () => {
  test("basic.json は ok（問題なし）", () => {
    const r = validateInput(load("basic.json"), { today: "2026-11-12" });
    expect(r).toEqual({ ok: true, status: "ok", issues: [] });
  });

  test("代襲（example2 相当）の入力はスキーマ検証を通る", () => {
    const r = validateInput(load("daishu.json"), { today: "2026-11-12" });
    expect(r.status).toBe("ok");
    expect(r.issues).toEqual([]);
  });
});

describe("エラー（V-E 系）", () => {
  test("V-E01 必須項目の欠け（スキーマ違反）", () => {
    const d = variant((d) => {
      delete (d.persons[0] as Partial<(typeof d.persons)[0]>).name;
    });
    const r = validateInput(d);
    expect(r.ok).toBe(false);
    expect(r.status).toBe("error");
    expect(r.issues[0]).toMatchObject({ code: "V-E01", severity: "error", path: "/persons/0/name" });
  });

  test("V-E01 ID の重複と存在しない ID の参照", () => {
    const d = variant((d) => {
      d.persons[3]!.id = "p3";
      d.parentage[1]!.childId = "p9";
    });
    const c = codes(d);
    expect(c.filter((x) => x === "V-E01").length).toBeGreaterThanOrEqual(2);
  });

  test("V-E01 相続人の続柄がない", () => {
    const d = variant((d) => {
      d.persons[2]!.relationshipLabel = null;
    });
    expect(validateInput(d).issues[0]).toMatchObject({ code: "V-E01", path: "/persons/2/relationshipLabel" });
  });

  test("V-E02 被相続人に死亡日がない", () => {
    const d = variant((d) => {
      delete d.persons[0]!.deathDate;
    });
    expect(codes(d)).toContain("V-E02");
  });

  test("V-E03 暦にない日付・未来の日付", () => {
    const d = variant((d) => {
      d.persons[1]!.birthDate = "1948-02-30";
      d.persons[3]!.birthDate = "2030-01-01";
    });
    const issues = validateInput(d, { today: "2026-11-12" }).issues.filter((i) => i.code === "V-E03");
    expect(issues.map((i) => i.path)).toEqual(["/persons/1/birthDate", "/persons/3/birthDate"]);
  });

  test("V-E04 出生日が死亡日より後", () => {
    const d = variant((d) => {
      d.persons[0]!.deathDate = "1940-01-01";
    });
    const issue = validateInput(d).issues.find((i) => i.code === "V-E04");
    expect(issue).toMatchObject({ personId: "p1", path: "/persons/0/deathDate" });
    expect(issue?.forUser).toContain("「法務太郎さん」");
  });

  test("V-E05 子が親より先に生まれている", () => {
    const d = variant((d) => {
      d.persons[2]!.birthDate = "1940-01-01";
    });
    expect(codes(d)).toContain("V-E05");
  });

  test("V-E06 自分が自分の親・親子関係の循環", () => {
    const self = variant((d) => {
      d.parentage[0]!.parents = ["p3", "p1"];
    });
    expect(codes(self)).toContain("V-E06");
    const cycle = variant((d) => {
      d.parentage.push({ childId: "p1", parents: ["p3"], kind: "biological" });
    });
    expect(validateInput(cycle).issues.find((i) => i.code === "V-E06")?.forAI).toMatch(/cycle/);
  });

  test("V-E06 親が3人以上", () => {
    const d = variant((d) => {
      d.parentage[0]!.parents = ["p1", "p2", "p4"];
    });
    expect(codes(d)).toContain("V-E06");
  });

  test("V-E07 被相続人の最後の住所がない／除票なしで本籍がない", () => {
    const noAddr = variant((d) => {
      d.persons[0]!.address = null;
    });
    expect(codes(noAddr)).toContain("V-E07");
    const unavailable = variant((d) => {
      d.persons[0]!.address = null;
      d.persons[0]!.addressUnavailable = true;
      d.persons[0]!.honseki = null;
      d.document.includeDecedentHonseki = false;
    });
    expect(
      validateInput(unavailable)
        .issues.filter((i) => i.code === "V-E07")
        .map((i) => i.path),
    ).toEqual(["/persons/0/honseki"]);
  });

  test("V-E08 申出人がいない", () => {
    const d = variant((d) => {
      d.persons[2]!.isApplicant = false;
    });
    expect(codes(d)).toEqual(["V-E08"]);
  });

  test("V-E09 被相続人とつながっていない人物", () => {
    const d = variant((d) => {
      d.persons.push({
        id: "p9",
        name: "法務三郎",
        birthDate: "1980-01-01",
        relationshipLabel: "三男",
        isApplicant: false,
      });
    });
    expect(validateInput(d).issues).toEqual([expect.objectContaining({ code: "V-E09", personId: "p9" })]);
  });

  test("V-E10 廃除された人が含まれている", () => {
    const d = variant((d) => {
      d.persons[3]!.disinherited = true;
    });
    expect(codes(d)).toEqual(["V-E10"]);
  });
});

describe("未確定（V-P01）", () => {
  test("pending の項目を列挙し、status は pending（ok は false）", () => {
    const d = variant((d) => {
      d.persons[3]!.birthDate = { pending: true, reason: "later", note: "戸籍で確認" };
      d.persons[3]!.address = { pending: true, reason: "unknown" };
    });
    const r = validateInput(d);
    expect(r.ok).toBe(false);
    expect(r.status).toBe("pending");
    expect(r.issues.map((i) => [i.code, i.path])).toEqual([
      ["V-P01", "/persons/3/birthDate"],
      ["V-P01", "/persons/3/address"],
    ]);
  });

  test("error と pending が両方あれば status は error、並びは error が先", () => {
    const d = variant((d) => {
      d.persons[3]!.address = { pending: true, reason: "unknown" };
      d.persons[2]!.isApplicant = false;
    });
    const r = validateInput(d);
    expect(r.status).toBe("error");
    expect(r.issues.map((i) => i.severity)).toEqual(["error", "pending"]);
  });
});

describe("警告（V-W 系）", () => {
  test("V-W06 「子」表記を選ぶと必ず警告し、生成は可能", () => {
    const d = variant((d) => {
      d.document.relationshipLabelStyle = "child";
    });
    const r = validateInput(d);
    expect(r.ok).toBe(true);
    expect(r.issues.map((i) => i.code)).toEqual(["V-W06"]);
    expect(r.issues[0]!.forUser).toContain("相続税の申告");
  });

  test("V-W02 先に亡くなった子に代襲者がいない", () => {
    const d = variant((d) => {
      d.persons[3]!.deathDate = "2020-01-01";
    });
    expect(codes(d)).toContain("V-W02");
  });

  test("V-W03 被相続人より後に亡くなった相続人（数次相続）", () => {
    const d = variant((d) => {
      d.persons[1]!.deathDate = "2025-08-01";
    });
    expect(codes(d, "2026-11-12")).toEqual(["V-W03"]);
  });

  test("V-W04 続柄と性別の食い違い", () => {
    const d = variant((d) => {
      d.persons[2]!.sex = "female";
    });
    expect(codes(d)).toEqual(["V-W04"]);
  });

  test("V-W01 子がいるのに父母も入っている", () => {
    const d = variant((d) => {
      d.persons.push({
        id: "f1",
        name: "法務一",
        birthDate: "1915-01-01",
        relationshipLabel: "父",
        isApplicant: false,
      });
      d.parentage.push({ childId: "p1", parents: ["f1"], kind: "biological" });
    });
    expect(codes(d)).toContain("V-W01");
  });

  test("V-W05 外字・異体字の可能性がある文字", () => {
    const d = variant((d) => {
      d.persons[3]!.name = "法務\u{20BB7}郎"; // 𠮷（拡張B）
    });
    expect(codes(d)).toEqual(["V-W05"]);
  });
});
