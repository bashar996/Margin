import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The page may only reach Google. When config/firebase.desktop.json names an emulator (made-up data
// on this computer), a build made with it may reach this computer as well.
const emulatorAccess = {
  name: 'emulator-access',
  transformIndexHtml(html) {
    let config = {};
    try { config = JSON.parse(fs.readFileSync('config/firebase.desktop.json', 'utf8')); } catch {}
    return config.emulator ? html.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:*") : html;
  },
};

export default defineConfig({
  plugins: [react(), emulatorAccess],
  base: './', // the built app is loaded from file:// by Electron
  server: { port: 5183, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
