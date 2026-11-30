// レイアウト層：入力 JSON → 配置 JSON。
// 純粋関数。DOM・Node API・乱数・現在時刻・ロケールに依存しない。座標はすべて 0.1mm の整数。
//
// 今の対応範囲：パターン「配偶者＋子」（1ページに収まる範囲）のみ。
// それ以外の形（子のみ・父母・兄弟姉妹・代襲・養子・前婚の子・相続放棄・複数ページ）は
// LayoutError（L-01／L-03）で止める。

import { isPending, type InputDocument, type Person, type Value } from "./input.ts";
import type { AuthorBlock, LayoutBox, LayoutDocument, LayoutEdge, PositionedText, TextLine } from "./layout-types.ts";
import * as K from "./constants.ts";
import { bracketed, spacedName, stripSpaces, textWidth, wrapText } from "./text.ts";
import { toWareki, WarekiError } from "./wareki.ts";

export class LayoutError extends Error {
  readonly code: string;
  readonly forAI: string;
  readonly forUser: string;
  readonly personId: string | undefined;
  constructor(code: string, forAI: string, forUser: string, personId?: string) {
    super(forAI);
    this.code = code;
    this.forAI = forAI;
    this.forUser = forUser;
    this.personId = personId;
  }
}

function unsupported(forAI: string, forUser: string, personId?: string): LayoutError {
  return new LayoutError("L-01", forAI, forUser, personId);
}

function val<T>(v: Value<T> | null | undefined, what: string): T {
  if (v === undefined || v === null || isPending(v)) {
    throw new LayoutError(
      "L-00",
      `${what} is missing or pending; run validation before layout.`,
      "まだ確認中の項目があるため、図を作れません。",
    );
  }
  return v as T;
}

function wareki(iso: string, p?: Person): string {
  try {
    return toWareki(iso);
  } catch (e) {
    if (e instanceof WarekiError) {
      throw new LayoutError(
        "L-04",
        `Cannot convert date ${iso} to wareki: ${e.message}`,
        "とても古い日付（明治5年以前）は、この道具では和暦に直せません。法務局に相談してください。",
        p?.id,
      );
    }
    throw e;
  }
}

/** 個人の文字ブロック（行分け・文字サイズまで決めたもの） */
interface Block {
  id: string;
  lines: TextLine[];
  /** 接続線をつなぐ行（0 始まり） */
  connectLine: number;
}

function blockWidth(lines: TextLine[]): number {
  return lines.reduce((m, l) => Math.max(m, textWidth(l.text, l.size)), 0);
}

function tooWide(p: Person | undefined, what: string): LayoutError {
  return new LayoutError(
    "L-02",
    `Text "${what}" does not fit in its column even after shrinking/wrapping.`,
    `「${what}」が長すぎて、図の枠に収まりません。表記を短くできるか（略さずに書く必要があるか）、一緒に確認させてください。`,
    p?.id,
  );
}

/** 住所の行（見出しなし。「最後の住所」の下に置く形） */
function addressLines(addr: string, maxW: number, p: Person | undefined): TextLine[] {
  const lines = wrapText(addr, K.FONT_SIZE, maxW);
  if (lines.length > K.MAX_ADDRESS_LINES) throw tooWide(p, addr);
  return lines.map((text) => ({ text, size: K.FONT_SIZE }));
}

/** 「住所　…」形式の行。2行目以降は見出しの幅だけ字下げする */
function labeledAddressLines(label: string, addr: string, maxW: number, p: Person | undefined): TextLine[] {
  const prefix = label + K.LABEL_SEP;
  const indent = "　".repeat([...prefix].length);
  const lines = wrapText(addr, K.FONT_SIZE, maxW, prefix, indent);
  if (lines.length > K.MAX_ADDRESS_LINES) throw tooWide(p, addr);
  return lines.map((text) => ({ text, size: K.FONT_SIZE }));
}

/** 1行で収まるべき行（出生・死亡・続柄など）。収まらなければ L-02 */
function fixedLine(text: string, maxW: number, p: Person | undefined): TextLine {
  if (textWidth(text, K.FONT_SIZE) > maxW) throw tooWide(p, text);
  return { text, size: K.FONT_SIZE };
}

/**
 * 氏名の行。折り返さず、標準 → 縮小1段 → 縮小2段の順に収まるサイズを選ぶ。
 * 下限でも収まらなければ、下限のサイズで行を増やす（申出人の表記を次の行へ送る → 氏名を2行に分ける）。
 */
function nameLines(name: string, applicant: boolean, maxW: number, p: Person | undefined): TextLine[] {
  const spaced = spacedName(name);
  const full = applicant ? spaced + K.APPLICANT_SUFFIX : spaced;
  for (const size of K.FONT_SIZE_STEPS) {
    if (textWidth(full, size) <= maxW) return [{ text: full, size }];
  }
  const min = K.FONT_SIZE_STEPS[K.FONT_SIZE_STEPS.length - 1];
  if (applicant && textWidth(spaced, min) <= maxW) {
    return [
      { text: spaced, size: min },
      { text: "（申出人）", size: min },
    ];
  }
  const wrapped = wrapText(spaced, min, maxW);
  if (wrapped.length > 2) throw tooWide(p, stripSpaces(name));
  const lines = wrapped.map((text) => ({ text, size: min }));
  if (applicant) lines.push({ text: "（申出人）", size: min });
  return lines;
}

function decedentBlock(d: Person, input: InputDocument): Block {
  const maxW = K.LEFT_COLUMN_MAX_WIDTH;
  const lines: TextLine[] = [];
  const showHonseki = input.document.includeDecedentHonseki === true || d.addressUnavailable === true;
  if (d.addressUnavailable !== true) {
    lines.push(fixedLine("最後の住所", maxW, d));
    lines.push(...addressLines(val(d.address, "decedent.address"), maxW, d));
  }
  if (showHonseki) {
    lines.push(fixedLine("最後の本籍", maxW, d));
    lines.push(...addressLines(val(d.honseki, "decedent.honseki"), maxW, d));
  }
  lines.push(fixedLine("出生" + K.LABEL_SEP + wareki(val(d.birthDate, "decedent.birthDate"), d), maxW, d));
  lines.push(fixedLine("死亡" + K.LABEL_SEP + wareki(val(d.deathDate, "decedent.deathDate"), d), maxW, d));
  lines.push(fixedLine("（被相続人）", maxW, d));
  lines.push(...nameLines(val(d.name, "decedent.name"), false, maxW, d));
  return { id: d.id, lines, connectLine: lines.length - 1 };
}

function heirBlock(p: Person, label: string, maxW: number): Block {
  const lines: TextLine[] = [];
  if (p.address !== undefined && p.address !== null) {
    lines.push(...labeledAddressLines("住所", val(p.address, `${p.id}.address`), maxW, p));
  }
  lines.push(fixedLine("出生" + K.LABEL_SEP + wareki(val(p.birthDate, `${p.id}.birthDate`), p), maxW, p));
  lines.push(fixedLine(bracketed(label), maxW, p));
  const labelIndex = lines.length - 1;
  lines.push(...nameLines(val(p.name, `${p.id}.name`), p.isApplicant, maxW, p));
  // 接続線は氏名の1行目につなぐ
  return { id: p.id, lines, connectLine: labelIndex + 1 };
}

function placeBlock(b: Block, x: number, y: number): LayoutBox {
  return {
    id: b.id,
    x,
    y,
    w: blockWidth(b.lines),
    h: b.lines.length * K.LINE_PITCH,
    lineHeight: K.LINE_PITCH,
    lines: b.lines,
    frame: "none",
  };
}

function connectY(b: Block, top: number): number {
  return top + b.connectLine * K.LINE_PITCH + K.TEXT_MID_OFFSET;
}

function seg(kind: LayoutEdge["kind"], x1: number, y1: number, x2: number, y2: number): LayoutEdge {
  return {
    kind,
    points: [
      [x1, y1],
      [x2, y2],
    ],
    style: "single",
    stroke: K.LINE_STROKE,
    gap: 0,
  };
}

/** 兄弟の並び順：order → 出生日 → 入力順。安定ソートで比較キーを明示する */
function sortSiblings(children: Person[], input: InputDocument): Person[] {
  const index = new Map(input.persons.map((p, i) => [p.id, i] as const));
  return children
    .map((p) => ({ p, i: index.get(p.id)! }))
    .sort((a, b) => {
      const oa = a.p.order ?? Number.MAX_SAFE_INTEGER;
      const ob = b.p.order ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      const ba = val(a.p.birthDate, "birthDate");
      const bb = val(b.p.birthDate, "birthDate");
      if (ba !== bb) return ba < bb ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ p }) => p);
}

interface SpouseChildren {
  decedent: Person;
  spouse: Person;
  children: Person[];
}

/** 入力がパターン「配偶者＋子」（今回の対応範囲）かを確かめ、構成員を取り出す */
function matchSpouseChildren(input: InputDocument): SpouseChildren {
  const byId = new Map(input.persons.map((p) => [p.id, p] as const));
  const decedent = byId.get(input.decedentId);
  if (!decedent)
    throw new LayoutError("L-00", "decedent not found; run validation first.", "亡くなった方が登録されていません。");
  const decedentDeath = val(decedent.deathDate, "decedent.deathDate");

  const unions = input.unions.filter((u) => u.partners.includes(decedent.id));
  if (unions.length === 0) {
    throw unsupported(
      "Pattern without a spouse (children only, etc.) is not supported yet in this milestone.",
      "配偶者のいない形の図は、まだ作れません（対応予定です）。",
    );
  }
  if (unions.length > 1) {
    throw unsupported(
      "Decedent with multiple unions is not supported yet.",
      "亡くなった方に複数の婚姻関係がある形の図は、まだ作れません。",
    );
  }
  const spouseId = unions[0]!.partners.find((id) => id !== decedent.id)!;
  const spouse = byId.get(spouseId)!;
  const spouseDeath = spouse.deathDate;
  if (typeof spouseDeath === "string" && spouseDeath < decedentDeath) {
    throw unsupported(
      "Spouse predeceased the decedent; this pattern is not supported yet.",
      "配偶者が先に亡くなっている形の図は、まだ作れません。",
      spouse.id,
    );
  }

  const childEntries = input.parentage.filter((r) => r.parents.includes(decedent.id));
  if (childEntries.length === 0) {
    throw unsupported(
      "Pattern without children (spouse + parents / siblings) is not supported yet in this milestone.",
      "お子さんのいない形の図（配偶者とご両親・ごきょうだい）は、まだ作れません（対応予定です）。",
    );
  }
  for (const r of childEntries) {
    const child = byId.get(r.childId)!;
    if (r.kind !== "biological") {
      throw unsupported(
        "Adopted children are not supported yet.",
        "養子のお子さんがいる形の図は、まだ作れません（対応予定です）。",
        child.id,
      );
    }
    if (!(r.parents.length === 2 && r.parents.includes(spouse.id))) {
      throw unsupported(
        "Children whose other parent is not the current spouse are not supported yet.",
        "前の結婚でのお子さんがいる形の図は、まだ作れません（対応予定です）。",
        child.id,
      );
    }
    if (child.deathDate !== undefined && child.deathDate !== null) {
      throw unsupported(
        "Deceased children (representation / successive inheritance) are not supported yet.",
        "亡くなっているお子さんがいる形の図（代襲など）は、まだ作れません（対応予定です）。",
        child.id,
      );
    }
  }
  const memberIds = new Set([decedent.id, spouse.id, ...childEntries.map((r) => r.childId)]);
  for (const p of input.persons) {
    if (!memberIds.has(p.id)) {
      throw unsupported(
        `Person ${p.id} is outside the spouse+children pattern; other patterns are not supported yet.`,
        "配偶者とお子さん以外の方を含む図は、まだ作れません（対応予定です）。",
        p.id,
      );
    }
    if (p.renounced === true) {
      throw unsupported(
        "Renounced heirs are not supported yet.",
        "相続放棄をした方を含む図は、まだ作れません（対応予定です）。",
        p.id,
      );
    }
  }
  const children = sortSiblings(
    childEntries.map((r) => byId.get(r.childId)!),
    input,
  );
  return { decedent, spouse, children };
}

function authorBlock(input: InputDocument, y: number): AuthorBlock {
  const a = input.document.author;
  const x = K.MARGIN_LEFT + Math.floor((K.CONTENT_WIDTH - K.AUTHOR_BOX_WIDTH) / 2);
  const x1 = x + K.AUTHOR_INSET_X;
  const x2 = x1 + K.AUTHOR_COL1;
  const x3 = x2 + K.AUTHOR_COL2;
  const valueMaxW = x + K.AUTHOR_BOX_WIDTH - K.AUTHOR_INSET_X - x3;
  const size = K.FONT_SIZE;
  const texts: PositionedText[] = [];
  let row = y + K.AUTHOR_INSET_Y;
  texts.push({ text: "作成日：", size, x: x1, y: row });
  texts.push({ text: wareki(val(input.document.createdDate, "document.createdDate")), size, x: x2, y: row });
  row += K.AUTHOR_ROW_PITCH;
  texts.push({ text: "作成者：", size, x: x1, y: row });
  texts.push({ text: "住所", size, x: x2, y: row });
  const addr = wrapText(val(a.address, "document.author.address"), size, valueMaxW);
  if (addr.length > K.MAX_ADDRESS_LINES) throw tooWide(undefined, val(a.address, ""));
  for (const line of addr) {
    texts.push({ text: line, size, x: x3, y: row });
    row += K.AUTHOR_ROW_PITCH;
  }
  texts.push({ text: "氏名", size, x: x2, y: row });
  const name = spacedName(val(a.name, "document.author.name"));
  if (textWidth(name, size) > valueMaxW) throw tooWide(undefined, stripSpaces(name));
  texts.push({ text: name, size, x: x3, y: row });
  const h = row - y + K.AUTHOR_BOTTOM_PAD;
  return { x, y, w: K.AUTHOR_BOX_WIDTH, h, stroke: K.LINE_STROKE, texts };
}

export function layoutDocument(input: InputDocument): LayoutDocument {
  const { decedent, spouse, children } = matchSpouseChildren(input);
  const childStyle = input.document.relationshipLabelStyle === "child";

  // ---- 表題（中央寄せの X は文字幅の規則で計算する） ----
  const titleText = `被相続人　${stripSpaces(val(decedent.name, "decedent.name"))}　　法定相続情報`;
  const titleW = textWidth(titleText, K.FONT_SIZE_TITLE);
  if (titleW > K.CONTENT_WIDTH) throw tooWide(decedent, titleText);
  const title: PositionedText = {
    text: titleText,
    size: K.FONT_SIZE_TITLE,
    x: K.MARGIN_LEFT + Math.floor((K.CONTENT_WIDTH - titleW) / 2),
    y: K.MARGIN_TOP,
  };

  // 系図の原点（左上）
  const ox = K.MARGIN_LEFT;
  const oy = K.MARGIN_TOP + K.TITLE_HEIGHT + K.TITLE_GAP;

  const boxes: LayoutBox[] = [];
  const edges: LayoutEdge[] = [];

  // ---- 左列：被相続人（上）・配偶者（下）と婚姻の二重線 ----
  const dBlock = decedentBlock(decedent, input);
  boxes.push(placeBlock(dBlock, ox, oy));
  const coupleTop = oy + dBlock.lines.length * K.LINE_PITCH;
  const spouseTop = coupleTop + K.COUPLE_GAP;
  // 二重線は配偶者の1行目の字に食い込まないよう、少し手前で止める（公式記載例の描き方）
  const marriageBottom = spouseTop - K.MARRIAGE_LINE_BOTTOM_GAP;
  const coupleMid = coupleTop + Math.floor((marriageBottom - coupleTop) / 2);
  const sBlock = heirBlock(
    spouse,
    val(spouse.relationshipLabel, `${spouse.id}.relationshipLabel`),
    K.LEFT_COLUMN_MAX_WIDTH,
  );
  boxes.push(placeBlock(sBlock, ox, spouseTop));
  const doubleX = ox + K.DOUBLE_LINE_X;
  edges.push({
    kind: "marriage",
    points: [
      [doubleX, coupleTop],
      [doubleX, marriageBottom],
    ],
    style: "double",
    stroke: K.DOUBLE_STROKE,
    gap: K.DOUBLE_GAP,
  });
  const parentBottom = spouseTop + sBlock.lines.length * K.LINE_PITCH;

  // ---- 右列：子 ----
  const busX = doubleX + K.PARENT_TO_BUS;
  const childX = busX + K.BUS_TO_CHILD;
  const gap = K.siblingGap(children.length);
  const connects: number[] = [];
  let y = oy;
  for (const c of children) {
    const label = childStyle ? "子" : val(c.relationshipLabel, `${c.id}.relationshipLabel`);
    const b = heirBlock(c, label, K.CHILD_COLUMN_MAX_WIDTH);
    boxes.push(placeBlock(b, childX, y));
    const cy = connectY(b, y);
    connects.push(cy);
    edges.push(seg("descent", busX, cy, childX, cy));
    y += b.lines.length * K.LINE_PITCH + gap;
  }
  const childrenBottom = y - gap;

  // ---- 二重線 → 縦バス ----
  edges.push(seg("descent", doubleX + Math.floor(K.DOUBLE_GAP / 2), coupleMid, busX, coupleMid));
  const busTop = Math.min(coupleMid, ...connects);
  const busBottom = Math.max(coupleMid, ...connects);
  edges.push(seg("descent", busX, busTop, busX, busBottom));

  // ---- 以下余白・作成者欄 ----
  const yohakuY = Math.max(parentBottom, childrenBottom) + K.DIAGRAM_TO_YOHAKU;
  boxes.push(
    placeBlock(
      { id: "@yohaku", lines: [{ text: "以下余白", size: K.FONT_SIZE }], connectLine: 0 },
      childX + K.YOHAKU_X,
      yohakuY,
    ),
  );
  const author = authorBlock(input, yohakuY + K.YOHAKU_TO_AUTHOR);

  // ---- 下 5cm に入っていないか（入っていればページ分割が要る＝今回は未対応） ----
  const bottom = author.y + author.h;
  if (bottom > K.DRAWABLE_BOTTOM) {
    throw new LayoutError(
      "L-03",
      `Diagram needs ${bottom} (0.1mm) but the drawable area ends at ${K.DRAWABLE_BOTTOM}; page splitting is not implemented yet.`,
      "人数や行数が多く、1枚に収まりません。複数枚に分ける機能はまだありません（対応予定です）。",
    );
  }

  return {
    font: { family: K.FONT_FAMILY },
    page: {
      width: K.PAGE_WIDTH,
      height: K.PAGE_HEIGHT,
      reservedBottom: K.RESERVED_BOTTOM,
      margin: { top: K.MARGIN_TOP, left: K.MARGIN_LEFT, right: K.MARGIN_RIGHT },
    },
    pages: [
      {
        index: 1,
        total: 1,
        title,
        boxes,
        edges,
        connectors: [],
        authorBlock: author,
      },
    ],
  };
}

/** 配置 JSON の文字列表現（決定的：キー順は型の定義順、2スペース字下げ、末尾改行） */
export function serializeLayout(doc: LayoutDocument): string {
  return JSON.stringify(doc, null, 2) + "\n";
}
