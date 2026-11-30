import type { InputDocument } from "./input.ts";

/** 最初に呼ぶツールが AI に返す、制度の説明・流れの比較・用意してもらうもの */
export const GUIDE_TEXT = `次の内容を、利用者にやさしい言葉で伝えてください（断定は避け、「〜できる可能性があります」と伝える）。画面には流れの比較図が出ます。画面が出ないアプリでは、下の図をそのまま見せてください。

## 法定相続情報一覧図とは
亡くなった方（被相続人）と相続人の関係を1枚にまとめた図です。法務局で認証を受けると「法定相続情報一覧図の写し」がもらえ、銀行・証券会社・法務局（不動産の登記）などで、戸籍謄本の束の代わりに使えます。
- よいところ：写しは無料で、必要な数だけもらえます。戸籍謄本の束を手続き先の数だけそろえなくてよいので、費用を抑えられる可能性があります（戸籍謄本は1通450円、除籍謄本・改製原戸籍は1通750円）。手続き先で戸籍の束を読む手間が減るので、手続きが早く進む可能性もあります。
- 手間がかかるところ：図を自分で作り、法務局に出して認証を受けるステップが増えます。図はこのツールで AI が代わりに作れます。

## 流れの比較
\`\`\`
戸籍謄本の束で手続きする場合
  役所 → 戸籍謄本の束 × 手続き先の数 → 銀行など（それぞれに提出・原本の返却待ち）

法定相続情報一覧図を使う場合
  役所 → 戸籍謄本の束 × 1 → 一覧図を作る（AI が代わりに作成）→ 法務局で認証 → 一覧図の写し（必要な数・無料）→ 銀行など（同時に進められる）
\`\`\`

## 作る場合に用意してもらうもの
- 亡くなった方の、生まれてから亡くなるまでの戸籍謄本（除籍謄本・改製原戸籍を含む）の画像すべて
- 相続人全員の、今の戸籍謄本（抄本）の画像
- 亡くなった方の住民票の除票（最後の住所が分かるもの）
- 亡くなった方のお名前と、相続する方のお名前（分からなければ、戸籍から AI が読み取ります）
画像は写真やスキャンで構いません。`;

/** 一覧図を出せる法務局を決める住所（どの住所を管轄する法務局でも出せる） */
export function officeHints(input: InputDocument): { label: string; address: string }[] {
  const decedent = input.persons.find((p) => p.id === input.decedentId);
  const hints: { label: string; address: string }[] = [];
  if (typeof decedent?.honseki === "string") hints.push({ label: "亡くなった方の本籍地", address: decedent.honseki });
  if (typeof decedent?.address === "string") {
    hints.push({ label: "亡くなった方の最後の住所地", address: decedent.address });
  }
  for (const p of input.persons) {
    if (p.isApplicant && typeof p.address === "string" && typeof p.name === "string") {
      hints.push({ label: `申出人（${p.name}さん）の住所地`, address: p.address });
    }
  }
  if (!hints.some((h) => h.label.startsWith("申出人")) && typeof input.document.author.address === "string") {
    hints.push({ label: "申出人（作成者）の住所地", address: input.document.author.address });
  }
  return hints;
}
