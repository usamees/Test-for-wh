const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/", "data/", "uploads/"] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: { ...globals.node } },
    rules: { "no-unused-vars": ["warn", { argsIgnorePattern: "^(_|req|res|next)$", caughtErrors: "none" }] }
  },
  {
    files: ["public/js/**/*.js", "site/data.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.browser, module: "readonly" } }
  }
];
