import { VideoProjectConfigSchema, type VideoProjectConfig } from "./project";

export function createDefaultProjectConfig(
  overrides: Partial<VideoProjectConfig> = {},
): VideoProjectConfig {
  const now = new Date().toISOString();
  return VideoProjectConfigSchema.parse({
    id: crypto.randomUUID(),
    title: "סרטון חדש",
    engine: "remotion",
    aspectRatio: "9:16",
    fps: 30,
    durationInSeconds: 5,
    theme: {
      backgroundColor: "#14213d",
      textColor: "#ffffff",
      accentColor: "#fca311",
      fontFamily: "Heebo, Arial, sans-serif",
    },
    audio: { voiceoverVolume: 1, musicVolume: 0.3 },
    captions: {
      enabled: false,
      segments: [],
      position: "bottom",
      style: { fontSize: 48, color: "#ffffff" },
    },
    scenes: [],
    status: "draft",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}
