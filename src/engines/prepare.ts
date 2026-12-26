import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeTotalDuration, type VideoProjectConfig } from '@/lib/schema/project';
import { assertFfmpeg, resolveAssetForRender, run } from './asset-resolver';
import { assertMediaKind, downloadAsset, type AssetKind } from './safe-download';
import { buildTimeline, FONT_FACES, type PreparedAssets } from './shared';

const ffmpeg = async (args: string[], label: string) => {
  await run('ffmpeg', ['-v', 'error', '-y', ...args], { timeout: 10 * 60_000, maxBuffer: 4 * 1024 * 1024 }).catch((e) => {
    throw new Error(`FFmpeg נכשל בעיבוד ${label}: ${String(e.stderr || e.message).trim().slice(-400)}`);
  });
};

// FFmpeg only ever sees local files. Remote assets are downloaded by downloadAsset() first.
const input = (file: string) => ['-protocol_whitelist', 'file', '-i', file];

/** Returns a validated local file for an asset URL. */
async function localAsset(url: string, kind: AssetKind, scratch: string) {
  const source = await resolveAssetForRender(url);
  if (/^https?:/i.test(source)) {
    await downloadAsset(source, scratch, kind);
    return scratch;
  }
  await assertMediaKind(source, kind, url);
  return source;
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
      const source = await localAsset(scene.assetUrl, scene.type, path.join(dir, 'assets', `raw-${i}`));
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
        const ext = await assertMediaKind(source, 'image', scene.assetUrl);
        // Animated GIFs are flattened to their first frame in both engines.
        const name = `assets/scene-${i}.${ext === 'gif' ? 'png' : ext}`;
        if (ext === 'gif') await ffmpeg([...input(source), '-frames:v', '1', path.join(dir, name)], `תמונה בסצנה ${i + 1}`);
        else await copyFile(source, path.join(dir, name));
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
        ...(loop ? ['-stream_loop', '-1'] : []), ...input(await localAsset(url, 'audio', path.join(dir, 'assets', `raw-${key}`))),
        '-vn', '-af', `asetpts=N/SR/TB,apad,atrim=end=${total}`, '-ar', '48000', '-ac', '2', path.join(dir, name),
      ], label);
      assets[key] = name;
    }
    await job(dir, assets);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
