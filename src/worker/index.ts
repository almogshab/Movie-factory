import { engines } from "@/engines";
import type { VideoProjectConfig } from "@/lib/schema/project";

// Placeholder: will be replaced by an async job queue.
export async function processRenderJob(config: VideoProjectConfig, outputPath: string) {
  await engines[config.engine].render(config, outputPath);
}
