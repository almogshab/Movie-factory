import { getDimensions, type VideoProjectConfig } from '@/lib/schema/project';
import { buildTimeline, captionPlacement, FONT_FACES, fontStack, LAYOUT, SCRIM, titleShadow, TRANSITION_SECONDS, type PreparedAssets } from '../shared';

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Builds the HyperFrames HTML composition. All user text is escaped. */
export function buildHtml(config: VideoProjectConfig, assets: PreparedAssets) {
  const { width, height } = getDimensions(config.aspectRatio);
  const { theme, captions, audio, fps } = config;
  const { scenes, totalFrames } = buildTimeline(config);
  const total = totalFrames / fps;
  const timed = (start: number, duration: number, track: number) =>
    `class="clip" data-start="${start}" data-duration="${duration}" data-track-index="${track}"`;

  const tweens: string[] = [];
  const sceneHtml = scenes.map(({ scene, from, frames }, i) => {
    const start = from / fps;
    const duration = frames / fps;
    const src = assets.media[scene.id];
    const media = !src ? ''
      : scene.type === 'video' ? `<video id="media-${i}" ${timed(start, duration, 1)} src="${src}" muted playsinline></video>`
      : `<img id="media-${i}" ${timed(start, duration, 1)} src="${src}" alt="">`;
    const text = scene.text
      ? `<div id="text-${i}" ${timed(start, duration, 2)}${scene.type === 'text' ? '' : ` style="background:${SCRIM}"`}><div class="text" dir="auto"><span>${escape(scene.text)}</span></div></div>`
      : '';
    const fromState = { fade: { opacity: 0 }, slide: { xPercent: -100 }, zoom: { opacity: 0, scale: 0.6 }, none: null }[scene.transition];
    if (fromState) {
      const toState = { opacity: 1, xPercent: 0, scale: 1, duration: Math.min(TRANSITION_SECONDS, duration), ease: 'power2.out' };
      tweens.push(`tl.fromTo("#scene-${i}", ${JSON.stringify(fromState)}, ${JSON.stringify(toState)}, ${start});`);
    }
    // The wrapper is not timed: it only carries the transition for its timed children.
    return `<div id="scene-${i}" class="scene">${media}${text}</div>`;
  });

  const place = Object.entries(captionPlacement(captions.position, config.aspectRatio)).map(([k, v]) => `${k}:${v}`).join(';');
  const captionHtml = !captions.enabled ? [] : captions.segments.flatMap((segment, i) => {
    const start = Math.ceil(segment.start * fps - 1e-6) / fps;
    // Like the other engine, only the first matching segment is shown when segments overlap.
    const covered = captions.segments.slice(0, i).reduce((end, s) => (s.start <= segment.start ? Math.max(end, s.end) : end), 0);
    const from = Math.max(start, Math.ceil(covered * fps - 1e-6) / fps);
    const to = Math.min(total, Math.ceil(segment.end * fps - 1e-6) / fps);
    if (to <= from) return [];
    const background = captions.style.backgroundColor ? ` style="background:${captions.style.backgroundColor}"` : '';
    return [`<div id="caption-${i}" ${timed(from, to - from, 10 + i)}><div class="caption" dir="auto"><span${background}>${escape(segment.text)}</span></div></div>`];
  });

  const sounds = ([['voiceover', audio.voiceoverVolume], ['music', audio.musicVolume]] as const).flatMap(([key, volume], i) =>
    assets[key] ? [`<audio id="${key}" data-start="0" data-duration="${total}" data-track-index="${1000 + i}" data-volume="${volume}" src="${assets[key]}"></audio>`] : []);

  const faces = FONT_FACES.map((f) =>
    `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-display:block;src:url('fonts/${f.file}') format('woff2');unicode-range:${f.unicodeRange}}`);

  return `<!doctype html>
<html lang="he">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${width}, height=${height}">
<style>
${faces.join('\n')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:${theme.backgroundColor}}
#root{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${theme.backgroundColor};color:${theme.textColor};font-family:${fontStack(theme.fontFamily)}}
.scene{position:absolute;inset:0}
.scene>.clip{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.scene>div.clip{display:flex;align-items:center;justify-content:center;padding:${LAYOUT.textPadding}px}
.text{max-width:100%;text-align:center;font-size:${LAYOUT.textSize}px;font-weight:700;line-height:${LAYOUT.lineHeight};white-space:pre-wrap;overflow-wrap:break-word}
.text span{display:inline-block;max-width:100%;text-shadow:${titleShadow()};border-bottom:${LAYOUT.accentHeight}px solid ${theme.accentColor}}
.caption{position:absolute;left:${LAYOUT.captionInset};right:${LAYOUT.captionInset};${place};text-align:center;font-size:${captions.style.fontSize}px;line-height:${LAYOUT.lineHeight};color:${captions.style.color};white-space:pre-wrap;z-index:5}
.caption span{padding-inline:${LAYOUT.captionPaddingInline};-webkit-box-decoration-break:clone;box-decoration-break:clone}
</style>
</head>
<body>
<div id="root" data-composition-id="project" data-start="0" data-duration="${total}" data-width="${width}" data-height="${height}">
${sceneHtml.join('\n')}
${captionHtml.join('\n')}
${sounds.join('\n')}
</div>
<script src="gsap.min.js"></script>
<script>
const tl = gsap.timeline({ paused: true });
${tweens.join('\n')}
tl.set({}, {}, ${total});
window.__timelines = window.__timelines || {};
window.__timelines["project"] = tl;
</script>
</body>
</html>`;
}
