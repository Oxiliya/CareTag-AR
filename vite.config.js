import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

// Test the same response headers locally that Netlify Drop serves in production.
const headers=Object.fromEntries(readFileSync(new URL('./public/_headers',import.meta.url),'utf8')
  .split(/\r?\n/).filter(line=>/^\s+[^:]+:/.test(line))
  .map(line=>{const pos=line.indexOf(':');return [line.slice(0,pos).trim(),line.slice(pos+1).trim()]}));

export default defineConfig({
  server:{host:'localhost'},
  preview:{host:'localhost',headers},
  build:{rollupOptions:{input:{
    app:fileURLToPath(new URL('./index.html',import.meta.url)),
    guide:fileURLToPath(new URL('./guide.html',import.meta.url)),
  }}},
});
