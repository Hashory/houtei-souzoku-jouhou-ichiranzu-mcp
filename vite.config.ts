import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    printWidth: 120,
    // 設計文書・公式例・生成物は整形の対象にしない（触らずに残す）
    ignorePatterns: ["*.md", "*.typ", "docs/official-examples/**", "out/**", "**/tests/golden/**"],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    ignorePatterns: ["docs/official-examples/**", "out/**"],
    options: { typeAware: true, typeCheck: true },
  },
  run: {
    cache: true,
  },
});
