import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Logs could leak email data. Storage goes through the few files below.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-console": "error",
      "no-restricted-globals": ["error", "localStorage", "sessionStorage", "indexedDB"],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "localStorage" },
        { object: "window", property: "sessionStorage" },
        { object: "document", property: "cookie" },
      ],
    },
  },
  {
    // Results, which disconnecting deletes.
    files: ["src/lib/store.ts"],
    rules: { "no-restricted-globals": ["error", "localStorage", "sessionStorage"] },
  },
  {
    // Running totals (numbers only), and whether to show notifications and play sounds.
    files: ["src/lib/totals.ts", "src/lib/totals.test.ts", "src/lib/notify.ts", "src/lib/sound.ts"],
    rules: { "no-restricted-properties": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "release/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
