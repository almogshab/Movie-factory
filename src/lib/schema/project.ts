import { z } from 'zod';

export const EngineSchema = z.enum(['remotion', 'hyperframes']);
export const AspectRatioSchema = z.enum(['9:16', '16:9', '1:1']);
export const FpsSchema = z.union([z.literal(24), z.literal(30), z.literal(60)]);
export const StatusSchema = z.enum(['draft', 'queued', 'rendering', 'completed', 'failed']);

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const asset = z.string().min(1);
const volume = z.number().min(0).max(1);

export const ThemeSchema = z.object({ backgroundColor: color, textColor: color, accentColor: color, fontFamily: z.string().min(1) });
export const AudioSchema = z.object({ voiceoverUrl: asset.optional(), musicUrl: asset.optional(), voiceoverVolume: volume, musicVolume: volume });

export const CaptionSegmentSchema = z
  .object({ start: z.number().min(0), end: z.number().positive(), text: z.string().min(1, 'טקסט הכתובית ריק') })
  .refine((s) => s.end > s.start, { message: 'זמן הסיום חייב להיות אחרי זמן ההתחלה', path: ['end'] });

export const CaptionsSchema = z.object({
  enabled: z.boolean(),
  segments: z.array(CaptionSegmentSchema),
  position: z.enum(['top', 'center', 'bottom']),
  style: z.object({ fontSize: z.number().positive(), color, backgroundColor: color.optional() }),
});

export const SceneSchema = z
  .object({
    id,
    type: z.enum(['text', 'image', 'video']),
    text: z.string().optional(),
    assetUrl: asset.optional(),
    durationInSeconds: z.number().positive('משך הסצנה חייב להיות חיובי'),
    transition: z.enum(['none', 'fade', 'slide', 'zoom']),
  })
  .refine((s) => s.type === 'text' || s.assetUrl, { message: 'סצנת תמונה או וידאו דורשת קובץ או URL', path: ['assetUrl'] });

export const VideoProjectConfigSchema = z.object({
  id,
  title: z.string().trim().min(1, 'חסר שם לסרטון').max(200),
  engine: EngineSchema,
  aspectRatio: AspectRatioSchema,
  fps: FpsSchema.default(30),
  durationInSeconds: z.number().positive(),
  theme: ThemeSchema,
  audio: AudioSchema,
  captions: CaptionsSchema,
  scenes: z.array(SceneSchema).min(1).superRefine((scenes, ctx) => {
    // Assets are mapped by scene.id, so a repeated id would mix up media between scenes.
    const seen = new Set<string>();
    scenes.forEach((scene, i) => {
      if (seen.has(scene.id)) ctx.addIssue({ code: 'custom', message: `מזהה סצנה כפול: ${scene.id}`, path: [i, 'id'] });
      seen.add(scene.id);
    });
  }),
  status: StatusSchema,
  outputPath: z.string().optional(),
  renderError: z.string().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Engine = z.infer<typeof EngineSchema>;
export type AspectRatio = z.infer<typeof AspectRatioSchema>;
export type Scene = z.infer<typeof SceneSchema>;
export type VideoProjectConfig = z.infer<typeof VideoProjectConfigSchema>;

export function computeTotalDuration(scenes: Pick<Scene, 'durationInSeconds'>[]) {
  return Math.round(scenes.reduce((sum, s) => sum + s.durationInSeconds, 0) * 1000) / 1000;
}

const DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
};

export function getDimensions(aspectRatio: AspectRatio) {
  return { ...DIMENSIONS[aspectRatio] };
}
