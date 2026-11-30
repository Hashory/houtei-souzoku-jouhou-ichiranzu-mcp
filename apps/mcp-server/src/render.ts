// 入力 → 検証 → レイアウト → Typst（wasm）で PDF と SVG を作る。
// wasm のコンパイルとフォントの読み込みは起動時に1回だけ。要求ごとに worker を1つ作って描き、終わったら捨てる（ADR 0003）。

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { LayoutError, layoutDocument, serializeLayout } from "./layout.ts";
import type { InputDocument } from "./input.ts";
import type { WorkerInput, WorkerOutput } from "./render-worker.ts";
import { validateInput, type Issue } from "./validate.ts";

const RENDER_TIMEOUT_MS = 20_000;

const require = createRequire(import.meta.url);
const wasmModule = await WebAssembly.compile(
  readFileSync(require.resolve("@brief-jetzt/wasm-typst/wasm_typst_bg.wasm")),
);
const bindingsUrl = pathToFileURL(require.resolve("@brief-jetzt/wasm-typst/wasm_typst_bg.js")).href;
const template = readFileSync(new URL("./ichiranzu.typ", import.meta.url), "utf8");
const font = toShared(readFileSync(new URL("../fonts/NotoSerifCJK-Regular.ttc", import.meta.url)));

/** worker ごとに写さずに済むよう、フォントは SharedArrayBuffer に置く */
function toShared(bytes: Uint8Array): Uint8Array {
  const shared = new Uint8Array(new SharedArrayBuffer(bytes.byteLength));
  shared.set(bytes);
  return shared;
}

class RenderError extends Error {}

/** 配置 JSON から PDF と SVG を作る */
function renderLayout(layout: string): Promise<{ pdf: Uint8Array; svg: string }> {
  const data: WorkerInput = { module: wasmModule, bindingsUrl, font, template, layout };
  const worker = new Worker(new URL("./render-worker.ts", import.meta.url), { workerData: data });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new RenderError(`render timed out after ${RENDER_TIMEOUT_MS} ms`));
      void worker.terminate();
    }, RENDER_TIMEOUT_MS);
    worker.once("message", (out: WorkerOutput) => {
      clearTimeout(timer);
      if (out.ok) resolve({ pdf: out.pdf, svg: out.svg });
      else reject(new RenderError(`typst: ${out.errors.join(" / ")}`));
      void worker.terminate();
    });
    worker.once("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

type Ichiranzu =
  | { status: "ok"; issues: Issue[]; pdf: Uint8Array; svg: string }
  | { status: "pending" | "error"; issues: Issue[] };

/** 入力から一覧図を作る。error か pending があれば描かずに issues を返す */
export async function makeIchiranzu(raw: unknown, today?: string): Promise<Ichiranzu> {
  const result = validateInput(raw, { today });
  if (result.status !== "ok") return { status: result.status, issues: result.issues };
  let layout: string;
  try {
    layout = serializeLayout(layoutDocument(raw as InputDocument));
  } catch (e) {
    if (!(e instanceof LayoutError)) throw e;
    const issue: Issue = { code: e.code, severity: "error", forAI: e.forAI, forUser: e.forUser };
    if (e.personId) issue.personId = e.personId;
    return { status: "error", issues: [issue] };
  }
  return { status: "ok", issues: result.issues, ...(await renderLayout(layout)) };
}
