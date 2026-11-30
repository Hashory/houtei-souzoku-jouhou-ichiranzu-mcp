// 1回の描画だけをする worker（ADR 0003）。描き終わったら worker ごと捨てるので、後片付けはしない。

import { parentPort, workerData } from "node:worker_threads";

export interface WorkerInput {
  module: WebAssembly.Module;
  bindingsUrl: string;
  font: Uint8Array;
  template: string;
  layout: string;
}

export type WorkerOutput = { ok: true; pdf: Uint8Array; svg: string } | { ok: false; errors: string[] };

// wasm-typst の生成コード（wasm_typst_bg.js）のうち、ここで使うものだけの型
interface Diagnostic {
  severity: number;
  message: string;
}
interface World {
  setFonts(fonts: unknown[]): void;
  setSourcesAndFiles(sources: unknown[], files: unknown[]): void;
  compile(inputs: Record<string, string>, nowMillis: number): Diagnostic[];
  render_pdf(): Uint8Array;
  render_svg(): string;
}
interface Bindings {
  __wbg_set_wasm(exports: WebAssembly.Exports): void;
  World: { new: () => World };
  FontInput: { new: (path: string, data: Uint8Array) => unknown };
  SourceInput: { new: (path: string, text: string) => unknown };
  DiagnosticSeverity: { Error: number };
}

const input = workerData as WorkerInput;
const bindings = (await import(input.bindingsUrl)) as Bindings;
const instance = await WebAssembly.instantiate(input.module, {
  "./wasm_typst_bg.js": bindings as unknown as WebAssembly.ModuleImports,
});
bindings.__wbg_set_wasm(instance.exports);
(instance.exports.__wbindgen_start as () => void)();

const world = bindings.World.new();
world.setFonts([bindings.FontInput.new("NotoSerifCJK-Regular.ttc", input.font)]);
world.setSourcesAndFiles([bindings.SourceInput.new("main.typ", input.template)], []);
// 現在時刻は固定する（同じ入力から同じ PDF）
const errors = world
  .compile({ layout: input.layout }, 0)
  .filter((d) => d.severity === bindings.DiagnosticSeverity.Error)
  .map((d) => d.message);

let out: WorkerOutput;
if (errors.length > 0) {
  out = { ok: false, errors };
} else {
  out = { ok: true, pdf: world.render_pdf(), svg: world.render_svg() };
}
parentPort!.postMessage(out);
