import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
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

export async function deleteProject(id: string) {
  try {
    await unlink(fileFor(id));
    return true;
  } catch (e) {
    if (isMissing(e)) return false;
    throw e;
  }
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
    createdAt: now,
    updatedAt: now,
  });
}
