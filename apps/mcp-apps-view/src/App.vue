<script setup lang="ts">
// 一覧図のプレビューと案内を出す画面。描画はサーバがする（画面は表示と保存口だけ）。
import { App } from "@modelcontextprotocol/ext-apps";
import { computed, onMounted, ref } from "vue";

interface IssueView {
  code: string;
  severity: "error" | "pending" | "warning";
  forUser: string;
}
interface CreateResult {
  kind: "create";
  status: "ok" | "pending" | "error";
  issues: IssueView[];
  savePageUrl?: string;
  offices?: { label: string; address: string }[];
}
interface GuideResult {
  kind: "guide";
}

const koseki = ["役所", "戸籍謄本の束 × 手続き先の数", "銀行など（それぞれに提出）"];
const ichiranzu = [
  "役所",
  "戸籍謄本の束 × 1",
  "一覧図を作る（AI が代わりに作成）",
  "法務局で認証",
  "一覧図の写し（必要な数・無料）",
  "銀行など（同時に進められる）",
];

const app = new App({ name: "houtei-souzoku-ichiranzu-view", version: "0.1.0" }, {}, { autoResize: true });

/** ツールの入力。postMessage で送り返すので、Proxy に包まれる ref には入れない */
let input: Record<string, unknown> | undefined;
const guide = ref(false);
const result = ref<CreateResult>();
const svg = ref<string>();
const pdfBase64 = ref<string>();
const message = ref("");
const previewError = ref("");

const svgUrl = computed(() => (svg.value ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.value)}` : ""));
const warnings = computed(() => result.value?.issues.filter((i) => i.severity === "warning") ?? []);
const toConfirm = computed(() => result.value?.issues.filter((i) => i.severity !== "warning") ?? []);

app.ontoolinput = (p) => {
  input = p.arguments;
};

app.ontoolresult = async (p) => {
  const sc = p.structuredContent as CreateResult | GuideResult | undefined;
  if (sc?.kind === "guide") {
    guide.value = true;
    return;
  }
  result.value = sc;
  if (sc?.status !== "ok") return;
  try {
    if (!input) throw new Error("ツールの入力が届いていません");
    const r = await app.callServerTool({ name: "render_ichiranzu_preview", arguments: input });
    const preview = r.structuredContent as { svg: string; pdfBase64: string } | undefined;
    if (r.isError || !preview) throw new Error("サーバがプレビューを返しませんでした");
    svg.value = preview.svg;
    pdfBase64.value = preview.pdfBase64;
  } catch (e) {
    previewError.value = `プレビューを表示できませんでした（${e instanceof Error ? e.message : String(e)}）。「PDF を保存」から保存ページを開いて保存できます。`;
  }
};

async function openSavePage(): Promise<void> {
  const url = result.value?.savePageUrl;
  if (!url) return;
  const r = await app.openLink({ url });
  if (r.isError) message.value = `保存ページを開けませんでした。AI に保存ページのリンクを聞いてください。`;
}

async function save(): Promise<void> {
  message.value = "";
  if (app.getHostCapabilities()?.downloadFile && pdfBase64.value) {
    const r = await app.downloadFile({
      contents: [
        {
          type: "resource",
          resource: { uri: "file:///法定相続情報一覧図.pdf", mimeType: "application/pdf", blob: pdfBase64.value },
        },
      ],
    });
    if (!r.isError) return;
  }
  await openSavePage();
}

onMounted(() => {
  void app.connect();
});
</script>

<template>
  <main>
    <section v-if="guide">
      <h1>法定相続情報一覧図を使うと</h1>
      <p>戸籍謄本の束を何通もそろえずに、相続の手続きを進められる可能性があります。</p>
      <h2>戸籍謄本の束で手続きする場合</h2>
      <ol class="flow">
        <li v-for="step in koseki" :key="step">{{ step }}</li>
      </ol>
      <h2>法定相続情報一覧図を使う場合</h2>
      <ol class="flow good">
        <li v-for="step in ichiranzu" :key="step" :class="{ ai: step.includes('AI') }">{{ step }}</li>
      </ol>
      <h2>作るときに用意するもの</h2>
      <ul>
        <li>亡くなった方の、生まれてから亡くなるまでの戸籍謄本の画像すべて</li>
        <li>相続人全員の、今の戸籍謄本の画像</li>
        <li>亡くなった方の住民票の除票</li>
        <li>亡くなった方と、相続する方のお名前</li>
      </ul>
    </section>

    <p v-else-if="!result" class="muted">一覧図を作っています…</p>

    <section v-else-if="result.status !== 'ok'">
      <h1>まだ図を作れません</h1>
      <p>次のことを確かめると、図を作れます。AI が一つずつ聞きます。</p>
      <ul>
        <li v-for="i in toConfirm" :key="i.code + i.forUser">{{ i.forUser }}</li>
      </ul>
    </section>

    <section v-else>
      <h1>法定相続情報一覧図ができました</h1>
      <img v-if="svgUrl" class="preview" :src="svgUrl" alt="一覧図のプレビュー" />
      <p v-else-if="previewError" class="warn">{{ previewError }}</p>
      <p v-else class="muted">プレビューを用意しています…</p>

      <div v-if="warnings.length > 0" class="warn">
        <p>念のため確かめてください</p>
        <ul>
          <li v-for="i in warnings" :key="i.code + i.forUser">{{ i.forUser }}</li>
        </ul>
      </div>

      <h2>このあとすること</h2>
      <ol>
        <li>プレビューの氏名・生年月日・続柄が、戸籍どおりか確かめる</li>
        <li>PDF を保存して、A4 の白い紙に印刷する</li>
        <li>作成者欄に記名する</li>
        <li>申出書・戸籍謄本の束・住民票の除票・本人確認書類と一緒に、法務局へ出す（郵送でも出せます）</li>
      </ol>

      <template v-if="result.offices?.length">
        <h2>出せる法務局</h2>
        <p>次のどれかの住所を管轄する法務局に出せます。</p>
        <ul>
          <li v-for="o in result.offices" :key="o.label">{{ o.label }}：{{ o.address }}</li>
        </ul>
      </template>

      <button type="button" @click="save">PDF を保存</button>
      <p v-if="message" class="warn">{{ message }}</p>
    </section>
  </main>
</template>

<style>
:root {
  color-scheme: light dark;
  font:
    15px/1.7 system-ui,
    sans-serif;
}
body {
  margin: 0;
}
main {
  padding: 12px 16px 16px;
}
h1 {
  font-size: 17px;
  margin: 0 0 8px;
}
h2 {
  font-size: 15px;
  margin: 16px 0 4px;
}
ul,
ol {
  margin: 4px 0;
  padding-left: 1.4em;
}
.preview {
  display: block;
  width: 100%;
  max-width: 520px;
  background: #fff;
  border: 1px solid #8886;
}
.muted {
  opacity: 0.7;
}
.warn {
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #e8a31322;
}
.warn p {
  margin: 0;
}
.flow {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  list-style: none;
  margin: 6px 0;
  padding: 0;
}
.flow li {
  position: relative;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid #8886;
  background: #8881;
}
.flow li + li::before {
  content: "→";
  position: absolute;
  left: -18px;
  opacity: 0.7;
}
.flow.good li {
  border-color: #16a34a88;
  background: #16a34a1a;
}
.flow li.ai {
  border-color: #2563eb;
  background: #2563eb22;
  font-weight: 600;
}
button {
  margin-top: 12px;
  padding: 10px 20px;
  border-radius: 8px;
  border: 1px solid #8888;
  background: #2563eb;
  color: #fff;
  font: inherit;
  cursor: pointer;
}
</style>
