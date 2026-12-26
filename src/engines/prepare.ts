import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeTotalDuration, type VideoProjectConfig } from '@/lib/schema/project';
import { MAX_MB, detectExtension } from '@/lib/assets';
import { assertFfmpeg, resolveAssetForRender, run } from './asset-resolver';
import { buildTimeline, FONT_FACES, type PreparedAssets } from './shared';

const ffmpeg = async (args: string[], label: string) => {
  await run('ffmpeg', ['-v', 'error', '-y', ...args], { timeout: 10 * 60_000, maxBuffer: 4 * 1024 * 1024 }).catch((e) => {
    throw new Error(`FFmpeg נכשל בעיבוד ${label}: ${String(e.stderr || e.message).trim().slice(-400)}`);
  });
};

// Remote inputs may only use network protocols, so a hostile playlist cannot read local files.
const input = (source: string) => [
  '-protocol_whitelist', /^https?:/.test(source) ? 'http,https,tcp,tls,crypto' : 'file',
  '-i', source,
];

async function fetchImage(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`הורדת התמונה נכשלה (${response.status}): ${url}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_MB.image * 1024 * 1024) throw new Error(`התמונה גדולה מ-${MAX_MB.image}MB: ${url}`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * Creates a self-contained work folder that both engines render from.
 * Videos are muted and looped to the scene length, music is looped and the
 * voiceover padded to the full length, so the engines cannot differ on any of it.
 */
export async function withWorkDir(
  config: VideoProjectConfig,
  job: (dir: string, assets: PreparedAssets) => Promise<void>,
) {
  await assertFfmpeg();
  const dir = await mkdtemp(path.join(tmpdir(), 'movie-factory-'));
  try {
    await mkdir(path.join(dir, 'assets'));
    await mkdir(path.join(dir, 'fonts'));
    await Promise.all(FONT_FACES.map((f) =>
      copyFile(path.join(process.cwd(), 'node_modules', '@fontsource', f.pkg, 'files', f.file), path.join(dir, 'fonts', f.file))));

    const assets: PreparedAssets = { media: {} };
    for (const [i, { scene, frames }] of buildTimeline(config).scenes.entries()) {
      if (scene.type === 'text' || !scene.assetUrl) continue;
      const source = await resolveAssetForRender(scene.assetUrl);
      if (scene.type === 'video') {
        const name = `assets/scene-${i}.mp4`;
        await ffmpeg([
          '-stream_loop', '-1', ...input(source), '-an',
          '-vf', `fps=${config.fps},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-frames:v', String(frames),
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
          '-g', String(config.fps), '-movflags', '+faststart', path.join(dir, name),
        ], `סרטון בסצנה ${i + 1}`);
        assets.media[scene.id] = name;
      } else {
        const bytes = /^https?:/.test(source) ? await fetchImage(source) : null;
        const raw = path.join(dir, 'assets', `raw-${i}`);
        if (bytes) await writeFile(raw, bytes);
        else await copyFile(source, raw);
        const ext = detectExtension(bytes ?? (await readFile(raw)));
        if (!ext || !['png', 'jpg', 'gif', 'webp'].includes(ext)) throw new Error(`הקובץ בסצנה ${i + 1} אינו תמונה נתמכת`);
        // Animated GIFs are flattened to their first frame in both engines.
        const name = `assets/scene-${i}.${ext === 'gif' ? 'png' : ext}`;
        if (ext === 'gif') await ffmpeg(['-i', raw, '-frames:v', '1', path.join(dir, name)], `תמונה בסצנה ${i + 1}`);
        else await copyFile(raw, path.join(dir, name));
        assets.media[scene.id] = name;
      }
    }

    const total = computeTotalDuration(config.scenes);
    for (const [key, url, loop, label] of [
      ['voiceover', config.audio.voiceoverUrl, false, 'הקריינות'],
      ['music', config.audio.musicUrl, true, 'המוזיקה'],
    ] as const) {
      if (!url) continue;
      const name = `assets/${key}.wav`;
      await ffmpeg([
        ...(loop ? ['-stream_loop', '-1'] : []), ...input(await resolveAssetForRender(url)),
        '-vn', '-af', `asetpts=N/SR/TB,apad,atrim=end=${total}`, '-ar', '48000', '-ac', '2', path.join(dir, name),
      ], label);
      assets[key] = name;
    }
    await job(dir, assets);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
