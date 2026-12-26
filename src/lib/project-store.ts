import { mkdir, readdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { withFileLock } from './file-lock';
import { outputFile } from './outputs';
import { computeTotalDuration, VideoProjectConfigSchema, type VideoProjectConfig } from './schema/project';

const dir = path.join(process.cwd(), 'data', 'projects');
const fileFor = (id: string) => path.join(dir, `${VideoProjectConfigSchema.shape.id.parse(id)}.json`);
const isMissing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';
const normalize = (config: VideoProjectConfig) =>
  VideoProjectConfigSchema.parse({ ...config, durationInSeconds: computeTotalDuration(config.scenes) });

export async function saveProject(config: VideoProjectConfig) {
  const valid = normalize({ ...config, updatedAt: new Date().toISOString() });
  await mkdir(dir, { recursive: true });
  const temp = `${fileFor(valid.id)}.${crypto.randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(valid, null, 2), 'utf8');
  await rename(temp, fileFor(valid.id));
  return valid;
}

export async function loadProject(id: string): Promise<VideoProjectConfig | null> {
  try {
    const raw = JSON.parse(await readFile(fileFor(id), 'utf8'));
    return normalize(raw);
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
}

// Serialises read-modify-write cycles, so the render worker, the editor and the MCP server never overwrite each other.
const locks = ((globalThis as { projectLocks?: Map<string, Promise<unknown>> }).projectLocks ??= new Map());

function withLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const locked = () => withFileLock(`${fileFor(id)}.lock`, task, { staleMs: 15_000 });
  const result = (locks.get(id) ?? Promise.resolve()).then(locked, locked);
  const tail = result.catch(() => {}).finally(() => { if (locks.get(id) === tail) locks.delete(id); });
  locks.set(id, tail);
  return result;
}

/** Returns null if the project no longer exists (it is never re-created). */
export function updateProject(id: string, change: (current: VideoProjectConfig) => VideoProjectConfig) {
  return withLock(id, async () => {
    const current = await loadProject(id);
    return current ? saveProject(change(current)) : null;
  });
}

export async function listProjects() {
  const names = await readdir(dir).catch((e) => {
    if (isMissing(e)) return [] as string[];
    throw e;
  });
  const loaded = await Promise.all(
    names.filter((n) => n.endsWith('.json')).map((n) =>
      loadProject(n.slice(0, -5)).catch((e) => {
        console.warn(`Skipping invalid project file ${n}`, e);
        return null;
      }),
    ),
  );
  return loaded.filter((p) => p !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function deleteProject(id: string) {
  return withLock(id, async () => {
    try {
      await unlink(fileFor(id));
    } catch (e) {
      if (isMissing(e)) return false;
      throw e;
    }
    await rm(outputFile(id), { force: true });
    return true;
  });
}

export async function duplicateProject(id: string) {
  const source = await loadProject(id);
  if (!source) return null;
  const suffix = ' (עותק)';
  const now = new Date().toISOString();
  return saveProject({
    ...source,
    id: crypto.randomUUID(),
    title: source.title.slice(0, 200 - suffix.length) + suffix,
    status: 'draft',
    outputPath: undefined,
    renderError: undefined,
    createdAt: now,
    updatedAt: now,
  });
}
