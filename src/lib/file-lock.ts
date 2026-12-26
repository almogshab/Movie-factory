import { mkdir, open, readFile, rm, stat, utimes } from 'node:fs/promises';
import path from 'node:path';

export function pidAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** A lock shared between processes (web server and MCP server). A dead owner's lock is taken over. */
export async function withFileLock<T>(file: string, task: () => Promise<T>, { staleMs = 60_000, retryMs = 25 } = {}): Promise<T> {
  await mkdir(path.dirname(file), { recursive: true });
  for (;;) {
    try {
      const handle = await open(file, 'wx');
      await handle.writeFile(String(process.pid)).finally(() => handle.close());
      break;
    } catch (e) {
      // Windows reports EPERM while a just-removed file is still closing.
      if (!['EEXIST', 'EPERM'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
      const owner = Number(await readFile(file, 'utf8').catch(() => ''));
      const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => 0);
      if (age > staleMs || (owner > 0 && !pidAlive(owner))) await rm(file, { force: true });
      else await new Promise((resolve) => setTimeout(resolve, retryMs));
    }
  }
  const beat = setInterval(() => void utimes(file, new Date(), new Date()).catch(() => {}), Math.min(5_000, staleMs / 3));
  try {
    return await task();
  } finally {
    clearInterval(beat);
    await rm(file, { force: true });
  }
}
