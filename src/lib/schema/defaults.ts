import { computeTotalDuration, VideoProjectConfigSchema, type VideoProjectConfig } from './project';

export function createDefaultProjectConfig(overrides: Partial<VideoProjectConfig> = {}): VideoProjectConfig {
  const now = new Date().toISOString();
  const scenes = overrides.scenes ?? [
    { id: crypto.randomUUID(), type: 'text' as const, text: 'כותרת ראשונה', durationInSeconds: 5, transition: 'fade' as const },
  ];
  return VideoProjectConfigSchema.parse({
    id: crypto.randomUUID(),
    title: 'סרטון חדש',
    engine: 'remotion',
    aspectRatio: '9:16',
    fps: 30,
    theme: { backgroundColor: '#14213d', textColor: '#ffffff', accentColor: '#fca311', fontFamily: 'Heebo, Arial, sans-serif' },
    audio: { voiceoverVolume: 1, musicVolume: 0.3 },
    captions: { enabled: false, segments: [], position: 'bottom', style: { fontSize: 48, color: '#ffffff' } },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    ...overrides,
    scenes,
    durationInSeconds: computeTotalDuration(scenes),
  });
}
