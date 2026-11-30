import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { GUIDE_TEXT, officeHints } from "./guide.ts";
import { inputSchema } from "./input.ts";
import { encodePayload } from "./payload.ts";
import { makeIchiranzu } from "./render.ts";
import type { Issue } from "./validate.ts";

const VIEW_URI = "ui://houtei-souzoku-ichiranzu/view.html";
const viewHtmlPath = createRequire(import.meta.url).resolve("mcp-apps-view/index.html");

const INSTRUCTIONS = `法定相続情報一覧図を作るためのサーバです。相手は相続手続き中の初心者で、気が動転していることもあります。ていねいに、やさしい言葉で話してください。
- 相続の手続きや、法定相続情報一覧図について話が出たら、まず start_ichiranzu を呼び、その内容（制度のよいところ・手間・流れの比較・用意してもらうもの）を伝えてください。
- 利用者が戸籍謄本などの画像を送ってきたら、画像から亡くなった方・相続人の氏名・生年月日・続柄・本籍・住所と家族の関係を読み取ります。読み取った内容を短くまとめて見せ、合っているか確かめてから create_ichiranzu を呼んでください。
- 読み取れない・画像にない値を推測で埋めないでください。分からないものは { "pending": true, "reason": "unknown" }、あとで確かめるものは reason を "later" にし、一つずつ聞いてください。
- 誰が相続人になるかなど、法的なことを断定しないでください。戸籍で確かめるよう案内し、迷う場合は法務局や専門家（司法書士など）を勧めてください。
- 氏名・続柄・住所は戸籍や住民票の書き方どおりに入れます。
- create_ichiranzu の結果に「確認すること」があれば、その文例をもとに一つずつ聞き直してください。
- 図ができたら、間違いがないか確かめてもらい、結果にある「出せる法務局」と「持っていくもの」を伝えてください。
- 保存ページの URL は、1文字も変えずに利用者に見せてください。`;

/** 日本の今日の日付（未来の日付の検査に使う） */
function todayInJapan(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

function issueLines(issues: Issue[]): string {
  return issues.map((i) => `- [${i.code}] ${i.forUser}（${i.forAI}）`).join("\n");
}

export function createMcpServer(origin: string): McpServer {
  const server = new McpServer({ name: "houtei-souzoku-ichiranzu", version: "0.1.0" }, { instructions: INSTRUCTIONS });

  registerAppTool(
    server,
    "start_ichiranzu",
    {
      title: "法定相続情報一覧図の案内",
      description:
        "相続の手続きや法定相続情報一覧図の話が出たら最初に呼ぶ。制度のよいところと手間、戸籍謄本の束で手続きする場合との流れの比較、作るときに用意してもらうものを返し、画面に比較図を出す。",
      _meta: { ui: { resourceUri: VIEW_URI } },
    },
    (): CallToolResult => ({
      content: [{ type: "text", text: GUIDE_TEXT }],
      structuredContent: { kind: "guide" },
    }),
  );

  registerAppTool(
    server,
    "create_ichiranzu",
    {
      title: "法定相続情報一覧図を作る",
      description:
        "聞き取った家族の関係から法定相続情報一覧図を作り、画面にプレビューを出す。足りない項目や確認することがあれば、図を作らずにそれを返す。",
      inputSchema,
      _meta: { ui: { resourceUri: VIEW_URI } },
    },
    async (input): Promise<CallToolResult> => {
      const r = await makeIchiranzu(input, todayInJapan());
      const issues = r.issues.map(({ code, severity, forUser }) => ({ code, severity, forUser }));
      if (r.status !== "ok") {
        return {
          content: [
            {
              type: "text",
              text: `まだ図を作れません。次のことを、一つずつ利用者に確かめてください。\n${issueLines(r.issues)}`,
            },
          ],
          structuredContent: { kind: "create", status: r.status, issues },
        };
      }
      const savePageUrl = `${origin}/save#${encodePayload(input)}`;
      const offices = officeHints(input);
      const notes = r.issues.length > 0 ? `\n\n利用者に伝えること：\n${issueLines(r.issues)}` : "";
      const officeText = offices.map((o) => `- ${o.label}：${o.address}`).join("\n");
      return {
        content: [
          {
            type: "text",
            text: `一覧図を作りました。画面にプレビューと保存ボタンが出ます。画面が出ないときは、この保存ページの URL をそのまま利用者に見せてください。
${savePageUrl}

利用者に、プレビューの氏名・生年月日・続柄が戸籍どおりか確かめてから、法務局で認証を受けるよう伝えてください。

出せる法務局：次のどれかの住所を管轄する法務局（亡くなった方名義の不動産がある場所の法務局でも出せます）。郵送でも出せます。住所から管轄の法務局の名前が分かれば添えてください。分からなければ、法務局のホームページの「管轄のご案内」で調べられると伝えてください。
${officeText}

持っていくもの：印刷して作成者欄に記名した一覧図、申出書（法務局のホームページや窓口にある）、戸籍謄本の束、亡くなった方の住民票の除票、申出人の本人確認書類（運転免許証のコピーなど）。${notes}`,
          },
        ],
        structuredContent: { kind: "create", status: "ok", issues, savePageUrl, offices },
      };
    },
  );

  registerAppTool(
    server,
    "render_ichiranzu_preview",
    {
      title: "プレビューと PDF を作る（画面専用）",
      description: "画面がプレビューの SVG と PDF を取りに来るためのツール。AI は呼ばない。",
      inputSchema,
      _meta: { ui: { resourceUri: VIEW_URI, visibility: ["app"] } },
    },
    async (input): Promise<CallToolResult> => {
      const r = await makeIchiranzu(input, todayInJapan());
      if (r.status !== "ok") {
        return { isError: true, content: [{ type: "text", text: issueLines(r.issues) }] };
      }
      return {
        content: [{ type: "text", text: "プレビューを作りました。" }],
        structuredContent: { svg: r.svg, pdfBase64: Buffer.from(r.pdf).toString("base64") },
      };
    },
  );

  registerAppResource(
    server,
    "一覧図のプレビュー",
    VIEW_URI,
    { mimeType: RESOURCE_MIME_TYPE, description: "法定相続情報一覧図のプレビューと保存" },
    async () => ({
      contents: [
        {
          uri: VIEW_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile(viewHtmlPath, "utf8"),
          _meta: { ui: { prefersBorder: true } },
        },
      ],
    }),
  );

  return server;
}
