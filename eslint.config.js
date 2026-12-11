import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
export default tseslint.config(
  { ignores: ["dist", "node_modules", ".release", "test-results"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname }, globals: { ...globals.browser, ...globals.node, Deno: "readonly" } },
  },
);
