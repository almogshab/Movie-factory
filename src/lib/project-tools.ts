// The single implementation of the project and render operations offered to external AI clients.
import { stat } from 'node:fs/promises';
import { z } from 'zod';
import { enqueueRender, recoverInterrupted } from '@/worker';
import { isJobAlive, readJob } from '@/worker/jobs';
import { ASSET_FILENAME } from './assets';
import { outputFile, outputUrl } from './outputs';
import { deleteProject, duplicateProject, listProjects, loadProject, saveProject, updateProject } from './project-store';
import { checkRenderable } from './render-preflight';
import { createDefaultProjectConfig } from './schema/defaults';
import {
  AspectRatioSchema, AudioSchema, CaptionsSchema, computeTotalDuration, EngineSchema, FpsSchema, SceneSchema,
  ThemeSchema, VideoProjectConfigSchema, type VideoProjectConfig,
} from './schema/project';

export class ToolError extends Error {
  constructor(readonly code: 'invalid_input' | 'not_found' | 'conflict' | 'unavailable' | 'internal', message: string, readonly issues?: string[]) {
    super(message);
  }
}

// ---------- input schemas ----------

const id = VideoProjectConfigSchema.shape.id;
const title = VideoProjectConfigSchema.shape.title;
const assetUrl = z
  .string()
  .refine((url) => {
    if (url.startsWith('/api/assets/')) return ASSET_FILENAME.test(url.slice('/api/assets/'.length));
    return /^https?:\/\//i.test(url) && URL.canParse(url);
  }, 'כתובת נכס חייבת להיות http(s) או /api/assets/<uuid>.<ext>')
  .describe('http(s) URL, or /api/assets/<uuid>.<ext> of an uploaded file. Local file paths are not accepted.');

const sceneShape = SceneSchema.shape;
const sceneInput = z.strictObject({
  id: sceneShape.id.optional().describe('Keep the id of an existing scene. Omit for a new scene.'),
  type: sceneShape.type,
  text: sceneShape.text,
  assetUrl: assetUrl.optional(),
  durationInSeconds: sceneShape.durationInSeconds,
  transition: sceneShape.transition.default('fade'),
});
const themeInput = z.strictObject(ThemeSchema.shape).partial();
const captionStyle = CaptionsSchema.shape.style.shape;
const captionsInput = z
  .strictObject({
    enabled: z.boolean(),
    position: CaptionsSchema.shape.position,
    segments: CaptionsSchema.shape.segments,
    style: z.strictObject({ fontSize: captionStyle.fontSize, color: captionStyle.color, backgroundColor: captionStyle.backgroundColor.unwrap().nullable() }).partial(),
  })
  .partial();
const audioInput = z
  .strictObject({
    voiceoverUrl: assetUrl.nullable(),
    musicUrl: assetUrl.nullable(),
    voiceoverVolume: AudioSchema.shape.voiceoverVolume,
    musicVolume: AudioSchema.shape.musicVolume,
  })
  .partial();

const editable = {
  title,
  engine: EngineSchema,
  aspectRatio: AspectRatioSchema,
  fps: FpsSchema,
  theme: themeInput,
  audio: audioInput,
  captions: captionsInput,
  scenes: z.array(sceneInput).min(1).max(200),
};
export const CreateProjectInput = z.strictObject(editable).partial().required({ title: true });
export const UpdateProjectInput = z.strictObject({ id, changes: z.strictObject(editable).partial() });
const ById = z.strictObject({ id });
const StatusInput = z
  .strictObject({ id: id.optional(), jobId: z.string().regex(/^[A-Za-z0-9_-]{1,64}\.[0-9a-f]{8}$/).optional() })
  .refine((v) => v.id || v.jobId, 'יש לשלוח id או jobId');

type Changes = z.infer<typeof UpdateProjectInput>['changes'];

/** null removes an optional value, undefined keeps the current one. */
function merge<T extends object>(current: T, changes: object = {}): T {
  const result: Record<string, unknown> = { ...current } as Record<string, unknown>;
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete result[key];
    else if (value !== undefined) result[key] = value;
  }
  return result as T;
}

function apply(current: VideoProjectConfig, changes: Changes): VideoProjectConfig {
  const { theme, audio, captions, scenes, ...rest } = changes;
  const nextScenes = scenes ? scenes.map((s) => ({ ...s, id: s.id ?? crypto.randomUUID() })) : current.scenes;
  const next = {
    ...merge(current, rest),
    theme: merge(current.theme, theme),
    audio: merge(current.audio, audio),
    captions: { ...merge(current.captions, { ...captions, style: undefined }), style: merge(current.captions.style, captions?.style) },
    scenes: nextScenes,
    durationInSeconds: computeTotalDuration(nextScenes),
  };
  // Cross-field rules (duplicate scene ids, media scenes need a file) live in the project schema.
  return VideoProjectConfigSchema.parse(next);
}

// ---------- helpers ----------

async function requireProject(projectId: string) {
  const project = await loadProject(projectId);
  if (!project) throw new ToolError('not_found', `הפרויקט לא נמצא: ${projectId}`);
  return recoverInterrupted(project);
}

const summary = (p: VideoProjectConfig) => ({
  id: p.id, title: p.title, engine: p.engine, aspectRatio: p.aspectRatio, fps: p.fps,
  durationInSeconds: p.durationInSeconds, sceneCount: p.scenes.length, status: p.status, updatedAt: p.updatedAt,
});

async function renderStatus(projectId: string, jobId?: string) {
  const project = await requireProject(projectId);
  const job = await readJob(projectId);
  if (jobId && job?.jobId !== jobId) throw new ToolError('not_found', `המשימה לא נמצאה או הוחלפה במשימה חדשה: ${jobId}`);
  const file = outputFile(project.id);
  const size = await stat(file).then((s) => s.size, () => 0);
  const done = project.status === 'completed' && size > 0;
  const running = isJobAlive(job);
  return {
    id: project.id,
    jobId: job?.jobId ?? null,
    status: project.status,
    progressPercent: done ? 100 : running ? Math.round(job!.progress * 100) : 0,
    error: project.renderError ?? null,
    output: done
      ? { url: new URL(outputUrl(project.id), process.env.APP_URL || 'http://localhost:3000').href, file, sizeBytes: size }
      : null,
  };
}

const EXAMPLE = {
  title: 'שלוש עובדות על הים',
  engine: 'hyperframes',
  aspectRatio: '9:16',
  scenes: [
    { type: 'text', text: 'ידעתם את זה?', durationInSeconds: 2 },
    { type: 'text', text: 'רוב הים עדיין לא מופה', durationInSeconds: 3, transition: 'slide' },
  ],
  captions: { enabled: true, segments: [{ start: 0, end: 2, text: 'בואו נצלול' }], style: { backgroundColor: '#000000' } },
} satisfies z.input<typeof CreateProjectInput>;

// ---------- tools ----------

type Tool<S extends z.ZodType> = { description: string; input: S; run: (args: z.output<S>) => Promise<unknown> };
const tool = <S extends z.ZodType>(description: string, input: S, run: Tool<S>['run']): Tool<S> => ({ description, input, run });

export const tools = {
  get_project_schema: tool(
    'Returns the project JSON structure, allowed values, rules and an example. Call this before creating or updating a project.',
    z.strictObject({}),
    async () => ({
      createProjectSchema: z.toJSONSchema(CreateProjectInput, { io: 'input' }),
      values: {
        engine: EngineSchema.options,
        aspectRatio: AspectRatioSchema.options,
        fps: [24, 30, 60],
        sceneType: sceneShape.type.options,
        transition: sceneShape.transition.options,
        captionPosition: CaptionsSchema.shape.position.options,
        fontFamily: ['Heebo, Arial, sans-serif', 'Rubik, Arial, sans-serif', 'Assistant, Arial, sans-serif'],
      },
      rules: [
        'Only title is required. Missing fields get defaults.',
        'id, status, outputPath, renderError and timestamps are set by the server.',
        'durationInSeconds of the project is the sum of the scenes.',
        'image and video scenes need assetUrl: http(s) or /api/assets/<uuid>.<ext>.',
        'Caption times are seconds from the start of the whole video.',
        'update_project: theme, audio, captions and captions.style are merged field by field. scenes and captions.segments replace the whole list. null removes voiceoverUrl, musicUrl or captions.style.backgroundColor.',
        'After render_project, poll get_render_status every few seconds until status is completed or failed.',
      ],
      example: EXAMPLE,
      updateExample: { id: '<project id>', changes: { engine: 'remotion', aspectRatio: '16:9', theme: { accentColor: '#00b4d8' } } },
    }),
  ),
  list_projects: tool('Lists all video projects, newest first.', z.strictObject({}), async () => ({
    projects: (await Promise.all((await listProjects()).map(recoverInterrupted))).map(summary),
  })),
  get_project: tool('Returns the full JSON of one project.', ById, async ({ id }) => ({ project: await requireProject(id) })),
  create_project: tool('Creates a new video project.', CreateProjectInput, async (input) => {
    const base = createDefaultProjectConfig({ title: input.title });
    return { project: await saveProject(apply(base, input as Changes)) };
  }),
  update_project: tool(
    'Changes a project: title, engine, aspect ratio, FPS, theme, scenes, captions or audio. Send only what changes.',
    UpdateProjectInput,
    async ({ id, changes }) => {
      const project = await updateProject(id, (current) => apply(current, changes));
      if (!project) throw new ToolError('not_found', `הפרויקט לא נמצא: ${id}`);
      return { project };
    },
  ),
  duplicate_project: tool('Copies a project as a new draft.', ById, async ({ id }) => {
    const project = await duplicateProject(id);
    if (!project) throw new ToolError('not_found', `הפרויקט לא נמצא: ${id}`);
    return { project };
  }),
  delete_project: tool('Permanently deletes a project and its rendered MP4. Confirm with the user first.', ById, async ({ id }) => {
    if (!(await deleteProject(id))) throw new ToolError('not_found', `הפרויקט לא נמצא: ${id}`);
    return { deleted: id };
  }),
  render_project: tool('Adds the project to the render queue and returns a jobId immediately.', ById, async ({ id }) => {
    const project = await requireProject(id);
    const problem = await checkRenderable(project);
    if (problem) throw new ToolError(problem.status === 503 ? 'unavailable' : 'invalid_input', problem.message);
    const { jobId, project: queued } = await enqueueRender(project);
    if (!queued) throw new ToolError('not_found', `הפרויקט לא נמצא: ${id}`);
    return { id, jobId, status: queued.status };
  }),
  get_render_status: tool('State, progress, error and output of a render. Send the project id or the jobId.', StatusInput, async ({ id, jobId }) => {
    const fromJob = jobId?.split('.')[0];
    if (id && fromJob && id !== fromJob) throw new ToolError('invalid_input', 'jobId אינו שייך לפרויקט הזה');
    return renderStatus(id ?? fromJob!, jobId);
  }),
};

export type ToolName = keyof typeof tools;
export const isToolName = (name: string): name is ToolName => Object.hasOwn(tools, name);

const describe = (error: z.ZodError) => error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);

/** Validates the arguments and runs a tool. Every failure is a ToolError. */
export async function callTool(name: string, args: unknown = {}): Promise<any> {
  if (!isToolName(name)) throw new ToolError('not_found', `כלי לא מוכר: ${name}`);
  const selected = tools[name] as Tool<z.ZodType>;
  const parsed = selected.input.safeParse(args ?? {});
  if (!parsed.success) throw new ToolError('invalid_input', 'הקלט אינו תקין', describe(parsed.error));
  try {
    return await selected.run(parsed.data);
  } catch (e) {
    if (e instanceof ToolError) throw e;
    if (e instanceof z.ZodError) throw new ToolError('invalid_input', 'הפרויקט שהתקבל אינו תקין', describe(e));
    console.error(`Tool ${name} failed`, e);
    throw new ToolError('internal', 'הפעולה נכשלה. הפרטים בלוג השרת.');
  }
}
