import type { VideoProjectConfig } from "@/lib/schema/project";

export interface RenderEngine {
  render(config: VideoProjectConfig, outputPath: string): Promise<void>;
}
