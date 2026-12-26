import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withWorkDir } from '../prepare';
import type { RenderEngine } from '../types';

export const remotionEngine: RenderEngine = {
  async render(config, outputPath, onProgress) {
    // Loaded lazily: these packages are heavy and only the worker needs them.
    const { bundle } = await import('@remotion/bundler');
    const { renderMedia, selectComposition } = await import('@remotion/renderer');
    await withWorkDir(config, async (dir, assets) => {
      // The bundle must live outside publicDir, or the public folder would copy itself.
      const outDir = await mkdtemp(path.join(tmpdir(), 'movie-factory-bundle-'));
      try {
        const serveUrl = await bundle({
          entryPoint: path.join(process.cwd(), 'src', 'engines', 'remotion', 'entry.tsx'),
          publicDir: dir,
          outDir,
        });
        const browser = {
          browserExecutable: process.env.CHROME_PATH || null,
          // A full desktop Chrome needs a different headless mode than the bundled shell.
          chromeMode: process.env.CHROME_PATH && !/headless[-_]shell/.test(process.env.CHROME_PATH) ? ('chrome-for-testing' as const) : ('headless-shell' as const),
        };
        const inputProps = { config, assets };
        const composition = await selectComposition({ serveUrl, id: 'project', inputProps, ...browser });
        await renderMedia({ serveUrl, composition, inputProps, codec: 'h264', pixelFormat: 'yuv420p', colorSpace: 'bt709', outputLocation: outputPath, overwrite: true, onProgress: ({ progress }) => onProgress?.(progress), ...browser });
      } finally {
        await rm(outDir, { recursive: true, force: true });
      }
    });
  },
};
