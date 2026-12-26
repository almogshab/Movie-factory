import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { engines } from '@/engines';
import { outputDir, outputFile, outputUrl } from '@/lib/outputs';
import { loadProject, updateProject } from '@/lib/project-store';
import type { VideoProjectConfig } from '@/lib/schema/project';

// In-process queue, concurrency = 1. Kept on globalThis so that every route bundle
// (and dev-mode reload) sees the same queue. State is persisted through project-store.
type Queue = { tail: Promise<void>; active: Map<string, Promise<VideoProjectConfig | null>> };
const queue = ((globalThis as { renderQueue?: Queue }).renderQueue ??= { tail: Promise.resolve(), active: new Map() });

export async function processRenderJob(config: VideoProjectConfig, outputPath: string) {
  await engines[config.engine].render(config, outputPath);
}

async function runJob(snapshot: VideoProjectConfig) {
  const { id } = snapshot;
  // null = the project was deleted while waiting.
  if (!(await updateProject(id, (p) => ({ ...p, status: 'rendering' })))) return;
  // The temp name must end with .mp4 so the encoders pick the right container.
  const temp = outputFile(`${id}.tmp-${crypto.randomUUID().slice(0, 8)}`);
  try {
    await mkdir(outputDir, { recursive: true });
    await processRenderJob(snapshot, temp);
    if (!(await stat(temp)).size) throw new Error('קובץ הפלט ריק');
    await rename(temp, outputFile(id));
    const saved = await updateProject(id, (p) => ({ ...p, status: 'completed', outputPath: outputUrl(id), renderError: undefined }));
    if (!saved) await rm(outputFile(id), { force: true });
  } catch (e) {
    console.error(`Render failed for project ${id}`, e);
    const message = e instanceof Error ? e.message : String(e);
    await updateProject(id, (p) => ({ ...p, status: 'failed', renderError: `הרינדור נכשל: ${message}`.slice(0, 1000) }));
  } finally {
    await rm(temp, { force: true });
  }
}

/** Adds a snapshot of the project to the queue. A project is never queued twice. */
export function enqueueRender(config: VideoProjectConfig) {
  const { id } = config;
  const existing = queue.active.get(id);
  if (existing) return existing.then(() => loadProject(id));
  const queued = updateProject(id, (p) => ({ ...p, status: 'queued', renderError: undefined }));
  queue.active.set(id, queued);
  queue.tail = queue.tail
    .then(async () => { if (await queued) await runJob(config); })
    .catch((e) => console.error(`Render queue error for project ${id}`, e))
    .finally(() => queue.active.delete(id));
  return queued;
}

/** A job that was queued or rendering when the server stopped can never finish. */
export async function recoverInterrupted(project: VideoProjectConfig) {
  if ((project.status !== 'queued' && project.status !== 'rendering') || queue.active.has(project.id)) return project;
  const updated = await updateProject(project.id, (p) =>
    queue.active.has(p.id) || (p.status !== 'queued' && p.status !== 'rendering')
      ? p
      : { ...p, status: 'failed', renderError: 'הרינדור הופסק כי השרת הופעל מחדש. לחצו שוב על ״צור סרטון״.' });
  return updated ?? project;
}
