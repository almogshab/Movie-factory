import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { engines } from '@/engines';
import { withFileLock } from '@/lib/file-lock';
import { outputDir, outputFile, outputUrl } from '@/lib/outputs';
import { loadProject, updateProject } from '@/lib/project-store';
import type { VideoProjectConfig } from '@/lib/schema/project';
import { HEARTBEAT_MS, isJobAlive, readJob, renderDir, writeJob, type RenderJobRecord } from './jobs';

// In-process queue. The "slot" file lock keeps concurrency = 1 across processes too.
// Kept on globalThis so that every route bundle (and dev-mode reload) sees the same queue.
type Entry = { job: RenderJobRecord; queued: Promise<VideoProjectConfig | null>; saving: Promise<void> };
type Queue = { tail: Promise<void>; active: Map<string, Entry> };
const queue = ((globalThis as { renderJobs?: Queue }).renderJobs ??= { tail: Promise.resolve(), active: new Map() });

export async function processRenderJob(config: VideoProjectConfig, outputPath: string, onProgress?: (fraction: number) => void) {
  await engines[config.engine].render(config, outputPath, onProgress);
}

/** Writes are chained, so a slow heartbeat can never overwrite a newer state. */
function saveJob(entry: Entry) {
  entry.saving = entry.saving.then(() => writeJob(entry.job)).catch((e) => console.error('Cannot save the render job', e));
  return entry.saving;
}

async function runJob(snapshot: VideoProjectConfig, entry: Entry) {
  const { id } = snapshot;
  // null = the project was deleted while waiting.
  if (!(await updateProject(id, (p) => ({ ...p, status: 'rendering' })))) return;
  entry.job.state = 'rendering';
  await saveJob(entry);
  // The temp name must end with .mp4 so the encoders pick the right container.
  const temp = outputFile(`${id}.tmp-${crypto.randomUUID().slice(0, 8)}`);
  try {
    await mkdir(outputDir, { recursive: true });
    await processRenderJob(snapshot, temp, (fraction) => { entry.job.progress = Math.min(0.99, Math.max(entry.job.progress, fraction)); });
    if (!(await stat(temp)).size) throw new Error('קובץ הפלט ריק');
    await rename(temp, outputFile(id));
    const saved = await updateProject(id, (p) => ({ ...p, status: 'completed', outputPath: outputUrl(id), renderError: undefined }));
    if (!saved) await rm(outputFile(id), { force: true });
    Object.assign(entry.job, { state: 'completed', progress: 1 });
  } catch (e) {
    console.error(`Render failed for project ${id}`, e);
    const message = `הרינדור נכשל: ${e instanceof Error ? e.message : String(e)}`.slice(0, 1000);
    await updateProject(id, (p) => ({ ...p, status: 'failed', renderError: message }));
    Object.assign(entry.job, { state: 'failed', error: message });
  } finally {
    await rm(temp, { force: true });
  }
}

/** Adds a snapshot of the project to the queue. A project is never queued twice, in any process. */
export async function enqueueRender(config: VideoProjectConfig): Promise<{ jobId: string; project: VideoProjectConfig | null }> {
  const { id } = config;
  const claim = await withFileLock(path.join(renderDir, `${id}.claim`), async () => {
    const running = queue.active.get(id);
    if (running) return { entry: running, isNew: false };
    const other = await readJob(id);
    if (other && isJobAlive(other)) return { jobId: other.jobId };
    const job: RenderJobRecord = { jobId: `${id}.${crypto.randomUUID().slice(0, 8)}`, projectId: id, pid: process.pid, state: 'queued', progress: 0, heartbeatAt: Date.now() };
    await writeJob(job);
    const queued = updateProject(id, (p) => ({ ...p, status: 'queued', renderError: undefined }));
    const entry: Entry = { job, queued, saving: Promise.resolve() };
    queue.active.set(id, entry);
    return { entry, isNew: true };
  });
  if (!claim.entry) return { jobId: claim.jobId!, project: await loadProject(id) };

  const { entry, isNew } = claim;
  if (isNew) {
    const beat = setInterval(() => void saveJob(entry), HEARTBEAT_MS);
    queue.tail = queue.tail
      .then(async () => {
        if (await entry.queued) await withFileLock(path.join(renderDir, 'slot.lock'), () => runJob(config, entry), { retryMs: 500 });
      })
      .catch(async (e) => {
        console.error(`Render queue error for project ${id}`, e);
        Object.assign(entry.job, { state: 'failed', error: String(e) });
      })
      .finally(async () => {
        clearInterval(beat);
        await saveJob(entry);
        queue.active.delete(id);
      });
  }
  await entry.queued;
  return { jobId: entry.job.jobId, project: await loadProject(id) };
}

/** Resolves when every job of this process has finished. */
export const drainRenderQueue = () => queue.tail;
export const hasActiveRenders = () => queue.active.size > 0;

/** A job whose process has stopped can never finish. */
export async function recoverInterrupted(project: VideoProjectConfig) {
  if ((project.status !== 'queued' && project.status !== 'rendering') || queue.active.has(project.id)) return project;
  if (isJobAlive(await readJob(project.id))) return project;
  const updated = await updateProject(project.id, (p) =>
    queue.active.has(p.id) || (p.status !== 'queued' && p.status !== 'rendering')
      ? p
      : { ...p, status: 'failed', renderError: 'הרינדור הופסק כי השרת הופעל מחדש. לחצו שוב על ״צור סרטון״.' });
  return updated ?? project;
}
