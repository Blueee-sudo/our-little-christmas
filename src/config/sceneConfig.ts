export const config = {
  year: 2026,
  particleCount: { desktop: 34000, mobile: 13000 },
  snowCount: { desktop: 1600, mobile: 500 },
  pixelRatio: { desktop: 1.5, mobile: 1.75 },
  autoRotateSpeed: 0.07,
  resumeDelay: 4500,
  transitionSeconds: 2.4,
  introSeconds: 7.2,
  slideSeconds: 3.8,
  audioPath: '/audio/christmas.m4a',
  themes: {
    classic: { background: '#050812', fog: '#081322', needles: '#326d51', gold: '#f5d28b', red: '#8b1835' },
    pink: { background: '#150e1c', fog: '#291a2b', needles: '#e9cbd8', gold: '#e8b4a8', red: '#bd6c91' }
  }
} as const;
export type Mode = 'tree' | 'galaxy' | 'together';
export type Theme = keyof typeof config.themes;
