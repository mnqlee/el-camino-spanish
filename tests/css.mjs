import { compile } from '/opt/npm-tools/node_modules/tailwindcss/dist/lib.mjs';
import fs from 'fs';
const tw = '/opt/npm-tools/node_modules/tailwindcss/';
const compiler = await compile('@import "tailwindcss";', {
  base: tw,
  loadStylesheet: async (id, base) => {
    const map = { 'tailwindcss': 'index.css', 'tailwindcss/theme': 'theme.css', 'tailwindcss/preflight': 'preflight.css', 'tailwindcss/utilities': 'utilities.css' };
    let f = map[id] || id.replace(/^\.\//, '');
    return { base: tw, path: tw + f, content: fs.readFileSync(tw + f, 'utf8') };
  },
});
const src = fs.readFileSync('../v11.jsx', 'utf8');
const cands = new Set(src.match(/[A-Za-z0-9_\-:\/\.\[\]#%!]+/g));
const out = compiler.build([...cands]);
fs.writeFileSync('app.css', out);
console.log('css bytes', out.length, 'has bg-emerald-500:', out.includes('bg-emerald-500'), 'has bg-sky-900/40:', out.includes('bg-sky-900\\/40'));
