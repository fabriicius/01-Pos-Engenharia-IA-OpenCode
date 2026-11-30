import { config } from "@repo/eslint-config/base";

const files = ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.mjs", "**/*.cjs"];

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...config.map((entry) =>
    Object.keys(entry).length === 1 && "ignores" in entry
      ? entry
      : { ...entry, files },
  ),
  {
    files,
    languageOptions: {
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ["@babel/preset-typescript"],
          plugins: [
            "@babel/plugin-syntax-jsx",
            ["@babel/plugin-syntax-decorators", { version: "legacy" }],
          ],
        },
      },
    },
  },
  {
    files,
    rules: {
      "no-unused-vars": "off",
    },
  },
  {
    files: ["load-tests/k6/**/*.js", "load-tests/k6/**/*.mjs"],
    languageOptions: {
      globals: { __ENV: "readonly", open: "readonly", console: "readonly" },
    },
    rules: { "turbo/no-undeclared-env-vars": "off" },
  },
];
