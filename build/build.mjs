// Rebuilds app.js and app.css from src/. Run from the repo root:
//   npm install
//   npm run build
import { build } from "esbuild";
import { compile } from "tailwindcss";
import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

await build({
  entryPoints: [path.join(root, "src/entry.jsx")],
  bundle: true, minify: true, format: "iife", platform: "browser", target: ["es2020", "safari15", "chrome90"],
  jsx: "automatic", loader: { ".jsx": "jsx" },
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: path.join(root, "app.js"), logLevel: "warning",
});

const twDir = path.dirname(require.resolve("tailwindcss/package.json"));
const files = { "tailwindcss": "index.css", "tailwindcss/theme": "theme.css", "tailwindcss/preflight": "preflight.css", "tailwindcss/utilities": "utilities.css" };
const compiler = await compile('@import "tailwindcss";', {
  base: twDir,
  loadStylesheet: async (id) => { const f = files[id] || id.replace(/^\.\//, ""); return { base: twDir, path: path.join(twDir, f), content: fs.readFileSync(path.join(twDir, f), "utf8") }; },
});
const src = fs.readFileSync(path.join(root, "src/app.jsx"), "utf8");
const css = compiler.build([...new Set(src.match(/[A-Za-z0-9_\-:\/\.\[\]#%!]+/g))]);
fs.writeFileSync(path.join(root, "app.css"), css);
console.log("built app.js", fs.statSync(path.join(root, "app.js")).size, "bytes; app.css", css.length, "bytes");
