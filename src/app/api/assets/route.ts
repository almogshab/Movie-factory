import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assetDir, detectExtension, MAX_MB, MIME } from '@/lib/assets';

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > (MAX_MB.video + 1) * 1024 * 1024) return fail('הקובץ גדול מדי', 413);
  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File)) return fail('לא נבחר קובץ', 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = detectExtension(bytes);
  if (!ext) return fail('סוג קובץ לא נתמך', 415);
  const kind = MIME[ext].split('/')[0] as keyof typeof MAX_MB;
  if (bytes.length > MAX_MB[kind] * 1024 * 1024) return fail(`הקובץ גדול מ-${MAX_MB[kind]}MB`, 413);
  const name = `${crypto.randomUUID()}.${ext}`;
  await mkdir(assetDir, { recursive: true });
  await writeFile(path.join(assetDir, name), bytes);
  return Response.json({ url: `/api/assets/${name}`, kind }, { status: 201 });
}
