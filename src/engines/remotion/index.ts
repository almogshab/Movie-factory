import type { RenderEngine } from "../types";

export const remotionEngine: RenderEngine = {
  async render() {
    throw new Error("Remotion rendering is not implemented yet");
  },
};
