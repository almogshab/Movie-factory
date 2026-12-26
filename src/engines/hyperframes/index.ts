import type { RenderEngine } from "../types";

export const hyperframesEngine: RenderEngine = {
  async render() {
    throw new Error("Hyperframes rendering is not implemented yet");
  },
};
