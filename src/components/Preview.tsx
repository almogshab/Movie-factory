'use client';

import { useState } from 'react';
import { captionBox, captionPlacement, SCRIM, titleShadow } from '@/engines/shared';
import { computeTotalDuration, getDimensions, type VideoProjectConfig } from '@/lib/schema/project';

export function Preview({ project, index }: { project: VideoProjectConfig; index: number }) {
  const { theme, captions, scenes, aspectRatio } = project;
  const scene = scenes[index];
  const { width, height } = getDimensions(aspectRatio);
  const [offset, setOffset] = useState(0);
  const time = computeTotalDuration(scenes.slice(0, index)) + Math.min(offset, scene.durationInSeconds);
  const caption = captions.enabled ? captions.segments.find((s) => time >= s.start && time < s.end) : undefined;
  const px = (value: number) => `${(value / width) * 100}cqw`;

  return (
    <div>
      <div
        className='relative mx-auto overflow-hidden'
        style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${(65 * width) / height}vh)`, containerType: 'inline-size', background: theme.backgroundColor, color: theme.textColor, fontFamily: theme.fontFamily }}
      >
        <div key={`${scene.id}-${scene.transition}`} className={`absolute inset-0 tr-${scene.transition}`}>
          {scene.type === 'image' && scene.assetUrl && <img src={scene.assetUrl} alt='' className='size-full object-cover' />}
          {scene.type === 'video' && scene.assetUrl && <video src={scene.assetUrl} className='size-full object-cover' autoPlay muted loop playsInline />}
          {scene.type !== 'text' && scene.text && <div className='absolute inset-0' style={{ background: SCRIM }} />}
          {scene.text && (
            <div className='absolute inset-0 flex items-center justify-center text-center font-bold break-words whitespace-pre-wrap' style={{ padding: px(80), fontSize: px(90) }}>
              <span dir='auto' style={{ display: 'inline-block', maxWidth: '100%', textShadow: titleShadow(px), borderBottom: `${px(14)} solid ${theme.accentColor}` }}>{scene.text}</span>
            </div>
          )}
        </div>
        {caption && (
          <p dir='auto' className='absolute inset-x-[5%] text-center whitespace-pre-wrap' style={{ ...captionPlacement(captions.position, aspectRatio), fontSize: px(captions.style.fontSize), color: captions.style.color }}>
            <span style={{ ...captionBox, background: captions.style.backgroundColor }}>{caption.text}</span>
          </p>
        )}
      </div>
      <label className='mt-3 block text-sm'>
        זמן: <bdi>{time.toFixed(1)}</bdi> שנ׳
        <input type='range' className='w-full' min={0} max={Math.max(0, scene.durationInSeconds - 0.1)} step={0.1} value={offset} onChange={(e) => setOffset(Number(e.target.value))} />
      </label>
    </div>
  );
}
