import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { OUTPUT_FILENAME, outputDir } from '@/lib/outputs';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const file = OUTPUT_FILENAME.test(filename) ? await open(path.join(outputDir, filename)).catch(() => null) : null;
  if (!file) return new Response('Not found', { status: 404 });
  const { size } = await file.stat();

  const headers: Record<string, string> = {
    'Content-Type': 'video/mp4',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  let start = 0;
  let end = size - 1;
  const partial = Boolean(range && (range[1] || range[2]));
  if (partial) {
    if (range![1]) {
      start = Number(range![1]);
      if (range![2]) end = Math.min(Number(range![2]), size - 1);
    } else {
      start = Math.max(0, size - Number(range![2])); // suffix range: the last N bytes
    }
    if (start > end) {
      await file.close();
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = String(end - start + 1);
  // Reading from the open handle keeps size and content consistent during a re-render.
  const stream = createReadStream('', { fd: file, start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status: partial ? 206 : 200, headers });
}
