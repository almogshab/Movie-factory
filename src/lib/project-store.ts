import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { VideoProjectConfigSchema, type VideoProjectConfig } from "./schema/project";

const dir = path.join(process.cwd(), "data", "projects");
const fileFor = (id: string) =>
  path.join(dir, `${VideoProjectConfigSchema.shape.id.parse(id)}.json`);

export async function saveProject(config: VideoProjectConfig) {
  const valid = VideoProjectConfigSchema.parse({ ...config, updatedAt: new Date().toISOString() });
  await mkdir(dir, { recursive: true });
  await writeFile(fileFor(valid.id), JSON.stringify(valid, null, 2), "utf8");
  return valid;
}

export async function loadProject(id: string): Promise<VideoProjectConfig | null> {
  try {
    return VideoProjectConfigSchema.parse(JSON.parse(await readFile(fileFor(id), "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
