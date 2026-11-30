// 入力 JSON の検証。形は zod（input.ts）で、家族関係の決まりはここで確かめる。
// 決定的であること：現在時刻は引数 today で外から渡す（渡さなければ未来日付の検査はしない）。

import type { z } from "zod";
import { compareIsoDate, parseIsoDate } from "./dates.ts";
import { inputSchema, isPending, type InputDocument, type Person } from "./input.ts";

type Severity = "error" | "pending" | "warning";

export interface Issue {
  code: string;
  severity: Severity;
  path?: string;
  personId?: string;
  /** 機械的で正確な説明（AI 向け） */
  forAI: string;
  /** 平易な日本語の文例（ユーザー向け。AI はこれをもとに一問ずつ聞き直す） */
  forUser: string;
}

interface ValidationResult {
  /** error も pending もないとき true（このときだけ最終 PDF を作れる） */
  ok: boolean;
  status: "ok" | "pending" | "error";
  issues: Issue[];
}

interface ValidateOptions {
  /** 今日の日付（YYYY-MM-DD）。与えると「未来の日付」（V-E03）を検査する */
  today?: string;
}

/** これより前の日付は和暦（新暦）に変換できない（明治6年1月1日の改暦） */
const SUPPORTED_DATE_MIN = "1873-01-01";

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, pending: 1, warning: 2 };

class Collector {
  readonly issues: Issue[] = [];
  add(issue: Issue): void {
    this.issues.push(issue);
  }
}

function personLabel(p: Person | undefined): string {
  if (!p) return "（どなたか分からない方）";
  return typeof p.name === "string" ? `「${p.name}さん」` : "（お名前がまだ決まっていない方）";
}

function schemaIssues(error: z.ZodError): Issue[] {
  // union などで同じ場所に複数のエラーが出るので、場所ごとにまとめる（出現順を保つ）
  const byPath = new Map<string, string[]>();
  for (const e of error.issues) {
    const keys = e.code === "unrecognized_keys" ? e.keys.map((k) => [...e.path, k]) : [e.path];
    for (const p of keys) {
      const path = p.length === 0 ? "/" : "/" + p.map(String).join("/");
      const message = e.code === "unrecognized_keys" ? "is not allowed (unknown property)" : e.message;
      const list = byPath.get(path) ?? [];
      if (!list.includes(message)) list.push(message);
      byPath.set(path, list);
    }
  }
  return [...byPath].map(([path, messages]) => ({
    code: "V-E01",
    severity: "error" as const,
    path,
    forAI: `Schema violation at ${path}: ${messages.join("; ")}.`,
    forUser:
      "入力データの形に問題があり、このままでは図を作れません。AI の側で入力を直しますので、少しお待ちください。",
  }));
}

/** 確定している日付の文字列（pending・null・未設定なら undefined） */
function dateOf(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function hasValue(v: unknown): boolean {
  return v !== undefined && v !== null;
}

export function validateInput(raw: unknown, options: ValidateOptions = {}): ValidationResult {
  const c = new Collector();

  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of schemaIssues(parsed.error)) c.add(issue);
    return finish(c);
  }
  const input: InputDocument = parsed.data;
  const persons = input.persons;
  const byId = new Map<string, Person>();
  const indexOf = new Map<string, number>();

  // ---- V-E01：ID の重複・参照切れ・必須の続柄 ----
  persons.forEach((p, i) => {
    if (byId.has(p.id)) {
      c.add({
        code: "V-E01",
        severity: "error",
        path: `/persons/${i}/id`,
        personId: p.id,
        forAI: `Duplicate person id "${p.id}".`,
        forUser: "同じ方が二重に登録されているようです。AI の側で入力を直します。",
      });
    } else {
      byId.set(p.id, p);
      indexOf.set(p.id, i);
    }
  });
  const unionIds = new Set<string>();
  input.unions.forEach((u, i) => {
    if (unionIds.has(u.id)) {
      c.add({
        code: "V-E01",
        severity: "error",
        path: `/unions/${i}/id`,
        forAI: `Duplicate union id "${u.id}".`,
        forUser: "同じ婚姻関係が二重に登録されているようです。AI の側で入力を直します。",
      });
    }
    unionIds.add(u.id);
    u.partners.forEach((pid, j) => {
      if (!byId.has(pid)) {
        c.add({
          code: "V-E01",
          severity: "error",
          path: `/unions/${i}/partners/${j}`,
          forAI: `unions[${u.id}] refers to unknown person id "${pid}".`,
          forUser: "登録されていない方との婚姻関係が入っています。AI の側で入力を直します。",
        });
      }
    });
  });
  input.parentage.forEach((r, i) => {
    if (!byId.has(r.childId)) {
      c.add({
        code: "V-E01",
        severity: "error",
        path: `/parentage/${i}/childId`,
        forAI: `parentage[${i}].childId refers to unknown person id "${r.childId}".`,
        forUser: "登録されていない方の親子関係が入っています。AI の側で入力を直します。",
      });
    }
    r.parents.forEach((pid, j) => {
      if (!byId.has(pid)) {
        c.add({
          code: "V-E01",
          severity: "error",
          path: `/parentage/${i}/parents/${j}`,
          forAI: `parentage[${i}].parents refers to unknown person id "${pid}".`,
          forUser: "登録されていない方の親子関係が入っています。AI の側で入力を直します。",
        });
      }
    });
  });
  persons.forEach((p, i) => {
    if (p.id === input.decedentId || p.role === "connector") return;
    if (!hasValue(p.relationshipLabel)) {
      c.add({
        code: "V-E01",
        severity: "error",
        path: `/persons/${i}/relationshipLabel`,
        personId: p.id,
        forAI: `persons[${p.id}].relationshipLabel is required for heirs.`,
        forUser: `${personLabel(p)}の続柄（戸籍に書かれている「長男」「妻」などの書き方）を教えてください。`,
      });
    }
  });

  // ---- V-E02：被相続人 ----
  const decedent = byId.get(input.decedentId);
  if (!decedent) {
    c.add({
      code: "V-E02",
      severity: "error",
      path: "/decedentId",
      forAI: `decedentId "${input.decedentId}" does not match any person.`,
      forUser: "亡くなった方が登録されていないようです。亡くなった方のお名前から教えてください。",
    });
  } else if (!hasValue(decedent.deathDate)) {
    c.add({
      code: "V-E02",
      severity: "error",
      path: `/persons/${indexOf.get(decedent.id)}/deathDate`,
      personId: decedent.id,
      forAI: `Decedent ${decedent.id} has no deathDate.`,
      forUser: `亡くなった方（${personLabel(decedent)}）の亡くなった日を教えてください。分からなければ「あとで確認」でも大丈夫です。`,
    });
  }

  // ---- V-E03：日付の実在・未来日付 ----
  const dateFields: { path: string; value: string; person?: Person; label: string }[] = [];
  const created = dateOf(input.document.createdDate);
  if (created) dateFields.push({ path: "/document/createdDate", value: created, label: "作成日" });
  persons.forEach((p, i) => {
    const b = dateOf(p.birthDate);
    if (b) dateFields.push({ path: `/persons/${i}/birthDate`, value: b, person: p, label: "生まれた日" });
    const d = dateOf(p.deathDate);
    if (d) dateFields.push({ path: `/persons/${i}/deathDate`, value: d, person: p, label: "亡くなった日" });
  });
  const validDates = new Set<string>();
  for (const f of dateFields) {
    const who = f.person ? personLabel(f.person) + "の" : "図の";
    if (!parseIsoDate(f.value)) {
      c.add({
        code: "V-E03",
        severity: "error",
        path: f.path,
        personId: f.person?.id,
        forAI: `${f.path} "${f.value}" is not a valid calendar date.`,
        forUser: `${who}${f.label}（${f.value}）が、暦にない日付になっています。もう一度確かめてもらえますか。`,
      });
      continue;
    }
    if (options.today && compareIsoDate(f.value, options.today) > 0) {
      c.add({
        code: "V-E03",
        severity: "error",
        path: f.path,
        personId: f.person?.id,
        forAI: `${f.path} "${f.value}" is in the future (today is ${options.today}).`,
        forUser: `${who}${f.label}が、今日より後の日付になっています。もう一度確かめてもらえますか。`,
      });
      continue;
    }
    if (compareIsoDate(f.value, SUPPORTED_DATE_MIN) < 0) {
      c.add({
        code: "V-E03",
        severity: "error",
        path: f.path,
        personId: f.person?.id,
        forAI: `${f.path} "${f.value}" is before ${SUPPORTED_DATE_MIN}; dates before the 1873 calendar reform cannot be converted to wareki.`,
        forUser: `${who}${f.label}がとても古い日付（明治5年以前）になっています。この道具では扱えないので、法務局に相談してください。`,
      });
      continue;
    }
    validDates.add(f.path);
  }
  const okDate = (path: string, v: unknown): string | undefined => (validDates.has(path) ? dateOf(v) : undefined);

  // ---- V-E04：出生日が死亡日より後 ----
  persons.forEach((p, i) => {
    const b = okDate(`/persons/${i}/birthDate`, p.birthDate);
    const d = okDate(`/persons/${i}/deathDate`, p.deathDate);
    if (b && d && compareIsoDate(b, d) > 0) {
      c.add({
        code: "V-E04",
        severity: "error",
        path: `/persons/${i}/deathDate`,
        personId: p.id,
        forAI: `persons[${p.id}].deathDate (${d}) is before birthDate (${b}).`,
        forUser: `${personLabel(p)}の亡くなった日が、生まれた日より前になっています。どちらかの日付をもう一度確かめてもらえますか。`,
      });
    }
  });

  // ---- V-E05：親子の時系列 ----
  input.parentage.forEach((r, i) => {
    const child = byId.get(r.childId);
    if (!child) return;
    const ci = indexOf.get(child.id)!;
    const cb = okDate(`/persons/${ci}/birthDate`, child.birthDate);
    if (!cb) return;
    for (const pid of r.parents) {
      const parent = byId.get(pid);
      if (!parent) continue;
      const pi = indexOf.get(pid)!;
      const pb = okDate(`/persons/${pi}/birthDate`, parent.birthDate);
      if (pb && compareIsoDate(cb, pb) < 0) {
        c.add({
          code: "V-E05",
          severity: "error",
          path: `/parentage/${i}`,
          personId: child.id,
          forAI: `Child ${child.id} (born ${cb}) is born before parent ${pid} (born ${pb}).`,
          forUser: `${personLabel(child)}の生まれた日が、親である${personLabel(parent)}の生まれた日より前になっています。どちらかの日付をもう一度確かめてもらえますか。`,
        });
      }
    }
  });

  // ---- V-E06：関係の矛盾 ----
  input.unions.forEach((u, i) => {
    if (u.partners[0] === u.partners[1]) {
      c.add({
        code: "V-E06",
        severity: "error",
        path: `/unions/${i}/partners`,
        personId: u.partners[0],
        forAI: `unions[${u.id}] pairs a person with themself.`,
        forUser: "同じ方どうしの婚姻関係が入っています。AI の側で入力を直します。",
      });
    }
  });
  const seenChild = new Set<string>();
  input.parentage.forEach((r, i) => {
    if (r.parents.includes(r.childId)) {
      c.add({
        code: "V-E06",
        severity: "error",
        path: `/parentage/${i}/parents`,
        personId: r.childId,
        forAI: `parentage[${i}]: person ${r.childId} is listed as their own parent.`,
        forUser: "ご自身が自分の親になっている関係が入っています。AI の側で入力を直します。",
      });
    }
    if (r.parents.length > 2) {
      c.add({
        code: "V-E06",
        severity: "error",
        path: `/parentage/${i}/parents`,
        personId: r.childId,
        forAI: `parentage[${i}] has ${r.parents.length} parents (max 2).`,
        forUser: "親が3人以上いる関係が入っています。AI の側で入力を直します。",
      });
    }
    if (new Set(r.parents).size !== r.parents.length) {
      c.add({
        code: "V-E06",
        severity: "error",
        path: `/parentage/${i}/parents`,
        personId: r.childId,
        forAI: `parentage[${i}] lists the same parent twice.`,
        forUser: "同じ方が親として二重に入っています。AI の側で入力を直します。",
      });
    }
    if (seenChild.has(r.childId)) {
      c.add({
        code: "V-E06",
        severity: "error",
        path: `/parentage/${i}/childId`,
        personId: r.childId,
        forAI: `Person ${r.childId} appears as childId in more than one parentage entry; merge them.`,
        forUser: "同じ方の親子関係が二重に入っています。AI の側で入力を直します。",
      });
    }
    seenChild.add(r.childId);
  });
  const cycle = findParentCycle(input);
  if (cycle) {
    c.add({
      code: "V-E06",
      severity: "error",
      path: "/parentage",
      personId: cycle[0],
      forAI: `Parentage contains a cycle: ${cycle.join(" -> ")}.`,
      forUser: "親子関係が輪のようにつながってしまっています。AI の側で入力を直します。",
    });
  }

  // ---- V-E07：被相続人の最後の住所／本籍 ----
  if (decedent) {
    const di = indexOf.get(decedent.id)!;
    if (!hasValue(decedent.address) && decedent.addressUnavailable !== true) {
      c.add({
        code: "V-E07",
        severity: "error",
        path: `/persons/${di}/address`,
        personId: decedent.id,
        forAI: "Decedent has no last address and addressUnavailable is not true.",
        forUser: `亡くなった方（${personLabel(decedent)}）が最後に住んでいた住所を教えてください。`,
      });
    }
    if (decedent.addressUnavailable === true && !hasValue(decedent.honseki)) {
      c.add({
        code: "V-E07",
        severity: "error",
        path: `/persons/${di}/honseki`,
        personId: decedent.id,
        forAI: "Decedent addressUnavailable is true, so honseki is required.",
        forUser: `住民票の除票が取れない場合は、亡くなった方（${personLabel(decedent)}）の最後の本籍が必要です。本籍を教えてください。`,
      });
    }
    if (input.document.includeDecedentHonseki === true && !hasValue(decedent.honseki)) {
      c.add({
        code: "V-E07",
        severity: "error",
        path: `/persons/${di}/honseki`,
        personId: decedent.id,
        forAI: "document.includeDecedentHonseki is true but the decedent has no honseki.",
        forUser: `亡くなった方（${personLabel(decedent)}）の最後の本籍を載せる設定になっていますが、本籍が入っていません。本籍を教えてください。`,
      });
    }
  }

  // ---- V-E08：申出人 ----
  if (decedent?.isApplicant) {
    c.add({
      code: "V-E08",
      severity: "error",
      path: `/persons/${indexOf.get(decedent.id)}/isApplicant`,
      personId: decedent.id,
      forAI: "The decedent cannot be the applicant.",
      forUser: "亡くなった方が「書類を出す方」になっています。書類を出すのはどなたか、もう一度教えてください。",
    });
  }
  if (!persons.some((p) => p.isApplicant && p.id !== input.decedentId)) {
    c.add({
      code: "V-E08",
      severity: "error",
      path: "/persons",
      forAI: "No person has isApplicant: true.",
      forUser: "法務局に書類を出す方（申出人）が、まだ決まっていません。どなたが出しますか。",
    });
  }

  // ---- V-E09：被相続人とつながっていない人物 ----
  if (decedent) {
    const reached = reachableFrom(decedent.id, input);
    persons.forEach((p, i) => {
      if (byId.get(p.id) === p && !reached.has(p.id)) {
        c.add({
          code: "V-E09",
          severity: "error",
          path: `/persons/${i}`,
          personId: p.id,
          forAI: `Person ${p.id} is not connected to the decedent via unions/parentage.`,
          forUser: `${personLabel(p)}が、亡くなった方とどういう関係か分からないため、図に描けません。どなたとの関係か教えてください。`,
        });
      }
    });
  }

  // ---- V-E10：廃除された人 ----
  persons.forEach((p, i) => {
    if (p.disinherited === true) {
      c.add({
        code: "V-E10",
        severity: "error",
        path: `/persons/${i}/disinherited`,
        personId: p.id,
        forAI: `Person ${p.id} is marked disinherited; disinherited persons must not be included in the input.`,
        forUser: `${personLabel(p)}は、家庭裁判所の手続きで相続できなくなった方（廃除）として入っています。この図には載せない決まりなので、外します。`,
      });
    }
  });

  // ---- V-P01：未確定の値 ----
  collectPending(input, c);

  // ---- 警告 ----
  if (decedent) warnings(input, decedent, byId, indexOf, okDate, c);

  return finish(c);
}

function finish(c: Collector): ValidationResult {
  const issues = c.issues
    .map((issue, i) => ({ issue, i }))
    .sort((a, b) => SEVERITY_ORDER[a.issue.severity] - SEVERITY_ORDER[b.issue.severity] || a.i - b.i)
    .map(({ issue }) => issue);
  const hasError = issues.some((i) => i.severity === "error");
  const hasPending = issues.some((i) => i.severity === "pending");
  const status = hasError ? "error" : hasPending ? "pending" : "ok";
  return { ok: status === "ok", status, issues };
}

function findParentCycle(input: InputDocument): string[] | null {
  // 子 → 親 の有向グラフで循環を探す。走査順は入力順で決定的。
  const parentsOf = new Map<string, string[]>();
  for (const r of input.parentage) {
    parentsOf.set(r.childId, [...(parentsOf.get(r.childId) ?? []), ...r.parents]);
  }
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    const s = state.get(id);
    if (s === 2) return null;
    if (s === 1) return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 1);
    stack.push(id);
    for (const p of parentsOf.get(id) ?? []) {
      if (p === id) continue; // 自己参照は別ルールで報告済み
      const found = visit(p);
      if (found) return found;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const p of input.persons) {
    const found = visit(p.id);
    if (found) return found;
  }
  return null;
}

function reachableFrom(start: string, input: InputDocument): Set<string> {
  const adj = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  };
  for (const u of input.unions) link(u.partners[0], u.partners[1]);
  for (const r of input.parentage) for (const p of r.parents) link(r.childId, p);
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const n of adj.get(id) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

const FIELD_LABEL: Record<string, string> = {
  name: "お名前",
  birthDate: "生まれた日",
  deathDate: "亡くなった日",
  address: "住所",
  honseki: "本籍",
  relationshipLabel: "続柄",
};

function collectPending(input: InputDocument, c: Collector): void {
  const reasonText = (v: { reason: string }) => (v.reason === "later" ? "あとで確認" : "分からない");
  const doc = input.document;
  const docFields: [string, unknown, string][] = [
    ["/document/createdDate", doc.createdDate, "作成日"],
    ["/document/author/name", doc.author.name, "図を作った人のお名前"],
    ["/document/author/address", doc.author.address, "図を作った人の住所"],
  ];
  for (const [path, v, label] of docFields) {
    if (isPending(v)) {
      c.add({
        code: "V-P01",
        severity: "pending",
        path,
        forAI: `${path} is pending (${v.reason}${v.note ? `: ${v.note}` : ""}).`,
        forUser: `まだ確認中の項目：${label}（${reasonText(v)}）`,
      });
    }
  }
  input.persons.forEach((p, i) => {
    for (const key of Object.keys(FIELD_LABEL)) {
      const v = (p as unknown as Record<string, unknown>)[key];
      if (isPending(v)) {
        c.add({
          code: "V-P01",
          severity: "pending",
          path: `/persons/${i}/${key}`,
          personId: p.id,
          forAI: `persons[${p.id}].${key} is pending (${v.reason}${v.note ? `: ${v.note}` : ""}).`,
          forUser: `まだ確認中の項目：${personLabel(p)}の${FIELD_LABEL[key]}（${reasonText(v)}）`,
        });
      }
    }
  });
}

const MALE_LABEL = /男|夫|父|兄|弟|祖父/;
const FEMALE_LABEL = /女|妻|母|姉|妹|祖母/;

function warnings(
  input: InputDocument,
  decedent: Person,
  byId: Map<string, Person>,
  indexOf: Map<string, number>,
  okDate: (path: string, v: unknown) => string | undefined,
  c: Collector,
): void {
  const di = indexOf.get(decedent.id)!;
  const decedentDeath = okDate(`/persons/${di}/deathDate`, decedent.deathDate);
  const childrenOf = (id: string) => input.parentage.filter((r) => r.parents.includes(id)).map((r) => r.childId);
  const parentsOf = (id: string) => input.parentage.find((r) => r.childId === id)?.parents ?? [];

  // V-W01：相続順位から見て不自然な組み合わせ（警告のみ。法的判断はしない）
  const children = childrenOf(decedent.id);
  const parents = parentsOf(decedent.id).filter((id) => byId.get(id)?.role !== "connector");
  const siblings = new Set<string>();
  for (const pid of parentsOf(decedent.id)) {
    for (const s of childrenOf(pid)) if (s !== decedent.id) siblings.add(s);
  }
  if (children.length > 0 && (parents.length > 0 || siblings.size > 0)) {
    c.add({
      code: "V-W01",
      severity: "warning",
      forAI:
        "Decedent has children in the input, but parents or siblings are also included as heirs. Normally only spouse and children (or their representatives) inherit.",
      forUser:
        "お子さんがいる場合、ふつうはご両親やごきょうだいは相続する方になりません。図に載せる方が合っているか、戸籍で確認してもらえますか。",
    });
  } else if (parents.length > 0 && siblings.size > 0) {
    c.add({
      code: "V-W01",
      severity: "warning",
      forAI:
        "Both parents and siblings of the decedent are included as heirs. Siblings normally inherit only when no parent (ascendant) inherits.",
      forUser:
        "ご両親が相続する方になる場合、ふつうはごきょうだいは相続する方になりません。図に載せる方が合っているか、戸籍で確認してもらえますか。",
    });
  }

  for (const [i, p] of input.persons.entries()) {
    if (p.id === decedent.id) continue;
    const death = okDate(`/persons/${i}/deathDate`, p.deathDate);
    // V-W02：被相続人より前に亡くなった子に代襲者がいない
    if (decedentDeath && death && compareIsoDate(death, decedentDeath) < 0 && children.includes(p.id)) {
      if (childrenOf(p.id).length === 0) {
        c.add({
          code: "V-W02",
          severity: "warning",
          path: `/persons/${i}`,
          personId: p.id,
          forAI: `Child ${p.id} died before the decedent but has no children (representation heirs) registered.`,
          forUser: `${personLabel(p)}は亡くなった方より先に亡くなっています。${personLabel(p)}にお子さん（お孫さん）はいらっしゃいますか。いなければ、そのままで大丈夫です。`,
        });
      }
    }
    // V-W03：被相続人より後に亡くなった相続人（数次相続の可能性）
    if (decedentDeath && death && compareIsoDate(death, decedentDeath) > 0 && p.role !== "connector") {
      c.add({
        code: "V-W03",
        severity: "warning",
        path: `/persons/${i}/deathDate`,
        personId: p.id,
        forAI: `Person ${p.id} died after the decedent (possible successive inheritance).`,
        forUser: `${personLabel(p)}は、亡くなった方より後に亡くなっています。この場合は手続きが複雑になることがあるので、法務局か専門家（司法書士など）に相談することをおすすめします。`,
      });
    }
    // V-W04：続柄と性別の食い違い
    const label = typeof p.relationshipLabel === "string" ? p.relationshipLabel : undefined;
    if (label && p.sex) {
      const mismatch =
        (p.sex === "female" && MALE_LABEL.test(label) && !FEMALE_LABEL.test(label)) ||
        (p.sex === "male" && FEMALE_LABEL.test(label) && !MALE_LABEL.test(label));
      if (mismatch) {
        c.add({
          code: "V-W04",
          severity: "warning",
          path: `/persons/${i}/relationshipLabel`,
          personId: p.id,
          forAI: `relationshipLabel "${label}" does not match sex "${p.sex}".`,
          forUser: `${personLabel(p)}の続柄が「${label}」になっていますが、性別と合っていないようです。戸籍の書き方を確かめてもらえますか。`,
        });
      }
    }
  }

  // V-W05：外字・旧字体・フォントにない可能性のある文字（近似の検出）
  const texts: [string, unknown, Person | undefined][] = [
    ["/document/author/name", input.document.author.name, undefined],
    ["/document/author/address", input.document.author.address, undefined],
  ];
  input.persons.forEach((p, i) => {
    texts.push([`/persons/${i}/name`, p.name, p]);
    texts.push([`/persons/${i}/address`, p.address, p]);
    texts.push([`/persons/${i}/honseki`, p.honseki, p]);
    texts.push([`/persons/${i}/relationshipLabel`, p.relationshipLabel, p]);
  });
  for (const [path, v, p] of texts) {
    if (typeof v !== "string") continue;
    const suspicious = [...v].filter(isSuspiciousChar);
    if (suspicious.length > 0) {
      c.add({
        code: "V-W05",
        severity: "warning",
        path,
        personId: p?.id,
        forAI: `${path} contains characters that may be gaiji/variant forms or missing from the font: ${suspicious.map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase()}`).join(", ")}.`,
        forUser: `「${v}」の中に、パソコンで正しく表示できないかもしれない字（${suspicious.join("・")}）があります。出来上がった図で、字の形が戸籍どおりか確かめてください。`,
      });
    }
  }

  // V-W06：「子」表記
  if (input.document.relationshipLabelStyle === "child") {
    c.add({
      code: "V-W06",
      severity: "warning",
      path: "/document/relationshipLabelStyle",
      forAI:
        'relationshipLabelStyle is "child". Per the official note, the resulting certificate cannot be used for some procedures (e.g. inheritance tax filing). Tell the user.',
      forUser:
        "続柄を「長男」「長女」ではなく「子」と書く設定になっています。この書き方だと、相続税の申告など、使えない手続きがあります。戸籍どおりの書き方に戻すこともできます。",
    });
  }
}

function isSuspiciousChar(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  return (
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK 互換漢字
    (cp >= 0x20000 && cp <= 0x3ffff) || // CJK 拡張 B 以降（JIS 第3・第4水準の一部を含む）
    (cp >= 0xe000 && cp <= 0xf8ff) || // 私用領域（外字）
    (cp >= 0xe0100 && cp <= 0xe01ef) || // 異体字セレクタ（IVS）
    (cp >= 0xfe00 && cp <= 0xfe0f) // 異体字セレクタ（SVS）
  );
}
