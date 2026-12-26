import path from 'node:path';

export const outputDir = path.join(process.cwd(), 'data', 'outputs');
export const OUTPUT_FILENAME = /^[A-Za-z0-9_-]{1,64}\.mp4$/;
export const outputFile = (name: string) => path.join(outputDir, `${name}.mp4`);
export const outputUrl = (id: string) => `/api/outputs/${id}.mp4`;
