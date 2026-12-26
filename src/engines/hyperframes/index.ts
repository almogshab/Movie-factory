import { copyFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { withWorkDir } from '../prepare';
import type { RenderEngine } from '../types';
import { buildHtml } from './composition';

// Uses the official Apache-2.0 HyperFrames producer: HTML -> deterministic frames -> FFmpeg.
export const hyperframesEngine: RenderEngine = {
  async render(config, outputPath, onProgress) {
    if (process.env.CHROME_PATH) process.env.PRODUCER_HEADLESS_SHELL_PATH ??= process.env.CHROME_PATH;
    const { createRenderJob, executeRenderJob } = await import('@hyperframes/producer');
    await withWorkDir(config, async (dir, assets) => {
      await copyFile(path.join(process.cwd(), 'node_modules', 'gsap', 'dist', 'gsap.min.js'), path.join(dir, 'gsap.min.js'));
      await writeFile(path.join(dir, 'index.html'), buildHtml(config, assets), 'utf8');
      const job = createRenderJob({ fps: { num: config.fps, den: 1 }, quality: 'standard', format: 'mp4' });
      // The producer reports progress as 0..100.
      await executeRenderJob(job, dir, outputPath, ({ progress }) => onProgress?.(progress / 100));
    });
  },
};
