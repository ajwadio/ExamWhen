import {defineConfig} from 'vite';
export default defineConfig({resolve:{alias:{'@astryxdesign/theme-neutral/fonts.css':new URL('./font-local.css',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')}},build:{assetsInlineLimit:Infinity}});
