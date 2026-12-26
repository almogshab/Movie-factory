// One small record per project, so every process can see who is rendering what.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pidAlive } from '@/lib/file-lock';
import { VideoProjectConfigSchema } from '@/lib/schema/project';

export const renderDir = path.join(process.cwd(), 'data', 'renders');
export const HEARTBEAT_MS = 5_000;
const STALE_MS = 60_000;

export type RenderJobRecord = {
  jobId: string;
  projectId: string;
  pid: number;
  state: 'queued' | 'rendering' | 'completed' | 'failed';
  /** 0..1 */
  progress: number;
  heartbeatAt: number;
  error?: string;
};

const fileFor = (projectId: string) => path.join(renderDir, `${VideoProjectConfigSchema.shape.id.parse(projectId)}.json`);

export async function readJob(projectId: string): Promise<RenderJobRecord | null> {
  try {
    return JSON.parse(await readFile(fileFor(projectId), 'utf8')) as RenderJobRecord;
  } catch {
    return null;
  }
}

export async function writeJob(job: RenderJobRecord) {
  await mkdir(renderDir, { recursive: true });
  const temp = `${fileFor(job.projectId)}.${crypto.randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify({ ...job, heartbeatAt: Date.now() }), 'utf8');
  await rename(temp, fileFor(job.projectId));
}

export const isJobAlive = (job: RenderJobRecord | null) =>
  Boolean(job && (job.state === 'queued' || job.state === 'rendering') && Date.now() - job.heartbeatAt < STALE_MS && pidAlive(job.pid));
