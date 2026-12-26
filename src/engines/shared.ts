// Pure logic used by BOTH engines. It is also bundled into the browser by Remotion,
// so: relative imports only, no Node APIs.
import type { VideoProjectConfig } from '../lib/schema/project';

export const TRANSITION_SECONDS = 0.6;
export const FONT_FAMILIES = ['Heebo', 'Rubik', 'Assistant'] as const;
export const FONT_WEIGHTS = [400, 700] as const;
export const FONT_SUBSETS = {
  hebrew: 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212',
} as const;

export const FONT_FACES = FONT_FAMILIES.flatMap((family) =>
  FONT_WEIGHTS.flatMap((weight) =>
    (Object.keys(FONT_SUBSETS) as (keyof typeof FONT_SUBSETS)[]).map((subset) => ({
      family,
      weight,
      unicodeRange: FONT_SUBSETS[subset],
      pkg: family.toLowerCase(),
      file: `${family.toLowerCase()}-${subset}-${weight}-normal.woff2`,
    })),
  ),
);

/** Files copied or generated for one render, as paths relative to the work folder. */
export type PreparedAssets = { media: Record<string, string>; voiceover?: string; music?: string };

/** Keeps only safe font names and always ends with a bundled Hebrew font. */
export function fontStack(fontFamily: string) {
  const names = fontFamily
    .split(',')
    .map((n) => n.replace(/[^\p{L}\p{N} _-]/gu, '').trim())
    .filter((n) => n && !/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(n));
  return [...new Set([...names, 'Heebo'])].map((n) => `'${n}'`).join(', ') + ', sans-serif';
}

/** Frame-exact schedule. Boundaries are rounded cumulatively so errors never add up. */
export function buildTimeline(config: VideoProjectConfig) {
  let seconds = 0;
  const scenes = config.scenes.map((scene) => {
    const from = Math.round(seconds * config.fps);
    seconds += scene.durationInSeconds;
    return { scene, from, frames: Math.round(seconds * config.fps) - from };
  });
  const totalFrames = Math.max(1, Math.round(seconds * config.fps));
  return { scenes: scenes.filter((s) => s.frames > 0), totalFrames };
}

export function captionPlacement(position: VideoProjectConfig['captions']['position'], aspectRatio: VideoProjectConfig['aspectRatio']) {
  if (position === 'top') return { top: '6%' };
  if (position === 'center') return { top: '50%', transform: 'translateY(-50%)' };
  // Reels, TikTok and Shorts cover the bottom of a vertical frame with their own controls.
  return { bottom: aspectRatio === '9:16' ? '20%' : '8%' };
}

/** Dims photos and footage behind a title. */
export const SCRIM = 'rgba(0, 0, 0, 0.45)';
export const titleShadow = (px: (n: number) => string = (n) => `${n}px`) =>
  `0 0 ${px(6)} rgba(0, 0, 0, 0.95), 0 ${px(4)} ${px(24)} rgba(0, 0, 0, 0.85)`;

// Layout in output pixels, matching the editor preview.
export const LAYOUT = { textPadding: 80, textSize: 90, accentHeight: 14, lineHeight: 1.3, captionInset: '5%', captionPaddingInline: '0.35em' };

/** The caption box: the same side padding on every wrapped line, so letters never touch the edge. */
export const captionBox = { paddingInline: LAYOUT.captionPaddingInline, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' } as const;
