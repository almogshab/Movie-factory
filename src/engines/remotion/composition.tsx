import { useEffect, useState } from 'react';
import {
  AbsoluteFill, Audio, cancelRender, continueRender, delayRender, Img, OffthreadVideo, Sequence,
  staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import type { Scene, VideoProjectConfig } from '../../lib/schema/project';
import { buildTimeline, captionBox, captionPlacement, FONT_FACES, fontStack, LAYOUT, SCRIM, titleShadow, TRANSITION_SECONDS, type PreparedAssets } from '../shared';

export type VideoProps = { config: VideoProjectConfig; assets: PreparedAssets };

function useFonts() {
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(FONT_FACES.map(async (f) => {
      const face = new FontFace(f.family, `url(${staticFile(`fonts/${f.file}`)})`, { weight: String(f.weight), unicodeRange: f.unicodeRange });
      document.fonts.add(await face.load());
    })).then(() => continueRender(handle), cancelRender);
  }, [handle]);
}

function SceneView({ scene, src, accent }: { scene: Scene; src?: string; accent: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = Math.min(TRANSITION_SECONDS, scene.durationInSeconds);
  const t = Math.min(1, frame / (seconds * fps));
  const p = 1 - (1 - t) ** 3;
  const style =
    scene.transition === 'fade' ? { opacity: p }
    : scene.transition === 'slide' ? { transform: `translateX(${(p - 1) * 100}%)` }
    : scene.transition === 'zoom' ? { opacity: p, transform: `scale(${0.6 + 0.4 * p})` }
    : {};
  return (
    <AbsoluteFill style={style}>
      {src && scene.type === 'image' && <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      {src && scene.type === 'video' && <OffthreadVideo muted src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      {scene.type !== 'text' && scene.text && <AbsoluteFill style={{ background: SCRIM }} />}
      <SceneText scene={scene} accent={accent} />
    </AbsoluteFill>
  );
}

function SceneText({ scene, accent }: { scene: Scene; accent: string }) {
  if (!scene.text) return null;
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: LAYOUT.textPadding, boxSizing: 'border-box' }}>
      <div dir='auto' style={{ maxWidth: '100%', textAlign: 'center', fontSize: LAYOUT.textSize, fontWeight: 700, lineHeight: LAYOUT.lineHeight, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' }}>
        <span style={{ display: 'inline-block', maxWidth: '100%', textShadow: titleShadow(), borderBottom: `${LAYOUT.accentHeight}px solid ${accent}` }}>{scene.text}</span>
      </div>
    </AbsoluteFill>
  );
}

export function ProjectVideo({ config, assets }: VideoProps) {
  useFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { theme, captions, audio } = config;
  const time = frame / fps;
  const caption = captions.enabled ? captions.segments.find((s) => time >= s.start && time < s.end) : undefined;

  return (
    <AbsoluteFill style={{ background: theme.backgroundColor, color: theme.textColor, fontFamily: fontStack(theme.fontFamily), overflow: 'hidden' }}>
      {buildTimeline(config).scenes.map(({ scene, from, frames }) => (
        <Sequence key={scene.id} from={from} durationInFrames={frames}>
          <SceneView scene={scene} src={assets.media[scene.id]} accent={theme.accentColor} />
        </Sequence>
      ))}
      {caption && (
        <div dir='auto' style={{ position: 'absolute', left: LAYOUT.captionInset, right: LAYOUT.captionInset, textAlign: 'center', fontSize: captions.style.fontSize, lineHeight: LAYOUT.lineHeight, color: captions.style.color, whiteSpace: 'pre-wrap', ...captionPlacement(captions.position, config.aspectRatio) }}>
          <span style={{ ...captionBox, background: captions.style.backgroundColor }}>{caption.text}</span>
        </div>
      )}
      {assets.voiceover && <Audio src={staticFile(assets.voiceover)} volume={audio.voiceoverVolume} />}
      {assets.music && <Audio src={staticFile(assets.music)} volume={audio.musicVolume} />}
    </AbsoluteFill>
  );
}
