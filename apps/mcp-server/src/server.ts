// HTTP の入口。/mcp（MCP）・/save（保存ページ）・/pdf（保存ページが PDF を取りに来る）・/healthz。
// 入力には個人情報が入るので、本文はログに残さない（ADR 0004）。

import { readFile } from "node:fs/promises";
import http from "node:http";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { decodePayload } from "./payload.ts";
import { makeIchiranzu } from "./render.ts";
import { createMcpServer } from "./tools.ts";

const PORT = Number(process.env.PORT ?? 8787);
const MAX_BODY = 256 * 1024;
const savePage = await readFile(new URL("./save.html", import.meta.url), "utf8");

function originOf(req: http.IncomingMessage): string {
  if (process.env.PUBLIC_ORIGIN) return process.env.PUBLIC_ORIGIN.replace(/\/$/, "");
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.split(",")[0]?.trim();
  const proto = first(req.headers["x-forwarded-proto"]) ?? "http";
  return `${proto}://${req.headers.host ?? `localhost:${PORT}`}`;
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > MAX_BODY) throw new Error("body too large");
  }
  return body;
}

function send(res: http.ServerResponse, status: number, body: string | Uint8Array, type: string): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

async function handleMcp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const body = req.method === "POST" ? (JSON.parse(await readBody(req)) as unknown) : undefined;
  // 状態を持たない（要求ごとにサーバとトランスポートを作る）
  const server = createMcpServer(originOf(req));
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}

/** 保存ページから届いた `z1.…` を描いて PDF を返す */
async function handlePdf(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  let input: unknown;
  try {
    input = decodePayload((await readBody(req)).trim());
  } catch {
    return send(res, 400, "入力を読めませんでした（URL が途中で崩れた可能性があります）", "text/plain; charset=utf-8");
  }
  const r = await makeIchiranzu(input);
  if (r.status !== "ok") {
    return send(res, 422, r.issues.map((i) => i.forUser).join("\n"), "text/plain; charset=utf-8");
  }
  send(res, 200, r.pdf, "application/pdf");
}

const httpServer = http.createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  const route = async () => {
    if (path === "/mcp") return handleMcp(req, res);
    if (path === "/save" && req.method === "GET") return send(res, 200, savePage, "text/html; charset=utf-8");
    if (path === "/pdf" && req.method === "POST") return handlePdf(req, res);
    if (path === "/healthz") return send(res, 200, "ok\n", "text/plain");
    send(res, 404, "not found\n", "text/plain");
  };
  route().catch((e: unknown) => {
    // 入力が入りうるので、パスとエラーの種類だけ残す
    console.error(`[error] ${req.method} ${path}: ${e instanceof Error ? e.name : "unknown"}`);
    if (!res.headersSent) send(res, 500, "internal error\n", "text/plain");
  });
});

httpServer.listen(PORT, () => console.log(`listening on :${PORT} (MCP: /mcp)`));
process.on("SIGTERM", () => httpServer.close(() => process.exit(0)));
