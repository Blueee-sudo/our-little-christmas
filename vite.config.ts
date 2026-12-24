import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { preparePhotos, applyNotes, notesFile } from './scripts/prepare-photos.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), {
    name: 'local-photo-discovery',
    async buildStart() { await preparePhotos(); },
    async closeBundle() {
      // 原图只作为本地输入；生产包仅包含经过 EXIF 清理的派生文件。
      const output = path.resolve('dist');
      const raw = path.resolve(output, 'photos');
      if (path.dirname(raw) !== output) throw new Error('Invalid raw-photo output path');
      await fs.rm(raw, { recursive: true, force: true });
    },
    configureServer(server) {
      let timer: ReturnType<typeof setTimeout>;
      let pending = Promise.resolve();
      // 读取大图也会触发 Windows 的文件事件；只有文件名、大小或修改时间真的变了才重新处理。
      const photoState = async () => {
        const dir = path.resolve('public/photos');
        const names = (await fs.readdir(dir)).sort();
        return (await Promise.all(names.map(async name => { const s = await fs.stat(path.join(dir, name)); return `${name}:${s.size}:${s.mtimeMs}`; }))).join('|');
      };
      let known = '';
      void photoState().then(state => { known = state; }).catch(() => {});
      const update = async (path: string) => {
        if (/public[\\/]photos[\\/]/.test(path) && /\.(jpg|jpeg|png|webp)$/i.test(path)) {
          clearTimeout(timer);
          timer = setTimeout(() => {
            pending = pending.then(async () => {
              const state = await photoState();
              if (state === known) return;
              await preparePhotos(); known = state; server.ws.send({ type: 'full-reload' });
            }).catch((error: unknown) => server.config.logger.error(`照片处理失败：${String(error)}`));
          }, 400);
        }
      };
      let notesTimer: ReturnType<typeof setTimeout>;
      const updateNotes = (file: string) => {
        if (path.basename(file) !== notesFile) return;
        clearTimeout(notesTimer);
        notesTimer = setTimeout(() => {
          pending = pending.then(async () => { await applyNotes(); server.ws.send({ type: 'full-reload' }); }).catch((error: unknown) => server.config.logger.error(`背面文字读取失败：${String(error)}`));
        }, 300);
      };
      server.watcher.on('change', updateNotes);
      server.watcher.on('add', update).on('change', update).on('unlink', update);
      server.httpServer?.once('close', () => { clearTimeout(timer); clearTimeout(notesTimer); });
    }
  }],
  build: { chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { three: ['three'], gestures: ['@mediapipe/tasks-vision'] } } } }
});
