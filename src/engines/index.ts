import type { Engine } from "@/lib/schema/project";
import { hyperframesEngine } from "./hyperframes";
import { remotionEngine } from "./remotion";
import type { RenderEngine } from "./types";

export const engines: Record<Engine, RenderEngine> = {
  remotion: remotionEngine,
  hyperframes: hyperframesEngine,
};
