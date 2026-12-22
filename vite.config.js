import {defineConfig} from 'vite';
export default defineConfig(({command})=>({
  appType:'mpa',
  resolve:{alias:{'@astryxdesign/theme-neutral/fonts.css':new URL('./font-local.css',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')}},
  // Prerender copies the approved catalogue and its assets into production.
  publicDir:command==='build' ? false : 'public',
}));
