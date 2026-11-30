// 入力（AI が出す「関係だけ」のデータ）の形。zod の定義を1か所の正とし、型もここから取る。
// ツールの inputSchema としても使うので、describe は AI が読む説明になる。

import { z } from "zod";

/** 「分からない」「あとで直す」を値として持つための未確定マーカー */
const pendingSchema = z
  .object({
    pending: z.literal(true),
    reason: z.enum(["unknown", "later"]),
    note: z.string().optional(),
  })
  .strict()
  .describe("未確定の値。分からない（unknown）・あとで確認（later）。推測で埋めずにこれを入れる");

const isoDate = z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, "YYYY-MM-DD で書く");
const text = z.string().min(1);
const dateValue = z.union([isoDate, pendingSchema]);
const textValue = z.union([text, pendingSchema]);

export const inputSchema = z
  .object({
    document: z
      .object({
        relationshipLabelStyle: z
          .enum(["koseki", "child"])
          .optional()
          .describe('続柄の書き方。既定は戸籍どおり（"koseki"）'),
        createdDate: dateValue.describe("作成日（YYYY-MM-DD）"),
        author: z
          .object({ name: textValue, address: textValue })
          .strict()
          .describe("作成者（申出人など、図を作った人）"),
        includeDecedentHonseki: z.boolean().optional().describe("被相続人の最後の本籍を載せるか（既定 false）"),
      })
      .strict(),
    decedentId: z.string().min(1).describe("被相続人（亡くなった方）の id"),
    persons: z
      .array(
        z
          .object({
            id: z.string().min(1),
            name: textValue.describe("戸籍どおりの氏名"),
            birthDate: dateValue,
            deathDate: z.union([dateValue, z.null()]).optional(),
            address: z.union([textValue, z.null()]).optional().describe("住所。相続人は載せる場合だけ入れる"),
            honseki: z.union([textValue, z.null()]).optional(),
            addressUnavailable: z.boolean().optional().describe("被相続人の住民票の除票などが取れない"),
            relationshipLabel: z
              .union([textValue, z.null()])
              .optional()
              .describe("戸籍どおりの続柄（妻・長男・長女など）。相続人には必須"),
            isApplicant: z.boolean().describe("申出人（法務局に書類を出す人）か"),
            renounced: z.boolean().optional(),
            disinherited: z.boolean().optional(),
            sex: z.enum(["male", "female"]).nullable().optional(),
            order: z.number().int().optional().describe("兄弟の並び順（既定は生まれた順）"),
            role: z.literal("connector").optional(),
          })
          .strict(),
      )
      .min(1),
    unions: z.array(z.object({ id: z.string().min(1), partners: z.tuple([text, text]) }).strict()),
    parentage: z.array(
      z
        .object({
          childId: z.string().min(1),
          parents: z.array(text).min(1),
          kind: z.enum(["biological", "adopted"]),
        })
        .strict(),
    ),
  })
  .strict();

type Pending = z.infer<typeof pendingSchema>;
export type Value<T> = T | Pending;
export type InputDocument = z.infer<typeof inputSchema>;
export type Person = InputDocument["persons"][number];

export function isPending(v: unknown): v is Pending {
  return typeof v === "object" && v !== null && (v as { pending?: unknown }).pending === true;
}
