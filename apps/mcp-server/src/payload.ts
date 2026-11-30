// 保存ページの URL の # の後ろに入れる入力の符号化（ADR 0005）。形式：`z1.<base64url(deflate-raw(JSON))>`

import { deflateRawSync, inflateRawSync } from "node:zlib";

export function encodePayload(input: unknown): string {
  return "z1." + deflateRawSync(JSON.stringify(input)).toString("base64url");
}

/** 読めなければ例外を投げる（URL が途中で崩れたときなど） */
export function decodePayload(payload: string): unknown {
  if (!payload.startsWith("z1.")) throw new Error("unknown payload format");
  return JSON.parse(inflateRawSync(Buffer.from(payload.slice(3), "base64url")).toString("utf8"));
}
