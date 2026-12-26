import { assertFfmpeg, resolveAssetForRender } from '@/engines/asset-resolver';
import type { VideoProjectConfig } from './schema/project';

/** The checks that must pass before a project may enter the queue. */
export async function checkRenderable(project: VideoProjectConfig): Promise<{ status: 422 | 503; message: string } | null> {
  try {
    await assertFfmpeg();
  } catch (e) {
    return { status: 503, message: (e as Error).message };
  }
  // Remote URLs are checked during the render itself; local files must exist now.
  const urls = [...project.scenes.map((s) => (s.type === 'text' ? undefined : s.assetUrl)), project.audio.voiceoverUrl, project.audio.musicUrl];
  try {
    for (const url of urls) if (url) await resolveAssetForRender(url);
  } catch (e) {
    return { status: 422, message: (e as Error).message };
  }
  return null;
}
