import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' 让打包结果放在任何子路径（如 GitHub Pages）都能打开
export default defineConfig({
  plugins: [react()],
  base: './',
});
