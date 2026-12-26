import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { assetDir, MIME } from '@/lib/assets';

export async function GET(request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  const ext = /^[0-9a-f-]{36}\.([a-z0-9]+)$/.exec(filename)?.[1];
  const data = ext && ext in MIME ? await readFile(path.join(assetDir, filename)).catch(() => null) : null;
  if (!data) return new Response('Not found', { status: 404 });
  const headers: Record<string, string> = {
    'Content-Type': MIME[ext as keyof typeof MIME],
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return new Response(new Uint8Array(data), { headers });
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${data.length}` } });
  headers['Content-Range'] = `bytes ${start}-${end}/${data.length}`;
  return new Response(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers });
}
