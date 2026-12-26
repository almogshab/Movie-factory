import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { ASSET_FILENAME, assetDir } from '@/lib/assets';

export const run = promisify(execFile);

/**
 * /api/assets/<uuid>.<ext> -> absolute path inside data/assets/.
 * http(s) URLs are returned unchanged. Anything else is rejected.
 */
export async function resolveAssetForRender(assetUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(assetUrl)) return new URL(assetUrl).href;
  const name = assetUrl.startsWith('/api/assets/') ? assetUrl.slice('/api/assets/'.length) : '';
  if (!ASSET_FILENAME.test(name)) throw new Error(`כתובת נכס לא חוקית: ${assetUrl}`);
  const missing = () => new Error(`קובץ הנכס לא נמצא: ${assetUrl}`);
  const root = await realpath(assetDir).catch(() => { throw missing(); });
  const file = await realpath(path.join(root, name)).catch(() => { throw missing(); });
  // realpath follows symlinks, so a link pointing outside data/assets/ is caught here.
  if (path.dirname(file) !== root || !(await stat(file)).isFile()) throw missing();
  return file;
}

export async function assertFfmpeg() {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    await run(tool, ['-version']).catch(() => {
      throw new Error(`${tool} לא נמצא במערכת. התקינו FFmpeg, ודאו שהוא ב-PATH והפעילו מחדש את השרת.`);
    });
  }
}
