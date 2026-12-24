export type Photo = { id: string; src: string; thumb: string; title?: string; date?: string; location?: string; caption?: string; back?: string; place?: string; demo?: boolean; width?: number; height?: number; album?: string };

// 按文件名填写。空字段不会显示。此文件只放演示文字；私人配文用同目录 photo-overrides.private.json。
export const photoOverrides: Record<string, Partial<Photo>> = {
  // '01.jpg': { title: '冬日的一天', date: '2026.12', caption: '希望明年的照片里还有大家。' },
};

export async function loadPhotos(): Promise<Photo[]> {
  try {
    const r = await fetch('/prepared/manifest.json');
    if (r.ok) {
      const entries: Photo[] = await r.json();
      if (entries.length) return entries.map(p => ({ ...p, ...photoOverrides[p.id] }));
    }
  } catch { /* 开发阶段使用原创插画 */ }
  return Array.from({ length: 18 }, (_, i) => ({
    id: `demo-${i + 1}`, src: `/demo-photos/${String(i + 1).padStart(2, '0')}.svg`,
    thumb: `/demo-photos/${String(i + 1).padStart(2, '0')}.svg`,
    title: ['Winter stillness', 'A little warmth', 'Under the stars', 'December light', 'Snowy evenings', 'Home for Christmas'][i % 6],
    caption: '原创冬日插画 · 照片占位', demo: true, album: 'shared', width: 600, height: 480
  }));
}
