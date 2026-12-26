import { assertFfmpeg, resolveAssetForRender } from '@/engines/asset-resolver';
import { loadProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';
import { enqueueRender } from '@/worker';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = VideoProjectConfigSchema.shape.id.safeParse((await params).id).data;
  let project;
  try {
    project = id ? await loadProject(id) : null;
  } catch {
    return Response.json({ error: 'קובץ הפרויקט אינו תקין' }, { status: 422 });
  }
  if (!project) return Response.json({ error: 'not found' }, { status: 404 });

  try {
    await assertFfmpeg();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
  // Remote URLs are checked during the render itself; local files must exist now.
  const urls = [...project.scenes.map((s) => (s.type === 'text' ? undefined : s.assetUrl)), project.audio.voiceoverUrl, project.audio.musicUrl];
  try {
    for (const url of urls) if (url) await resolveAssetForRender(url);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 422 });
  }

  const queued = await enqueueRender(project);
  return queued ? Response.json(queued, { status: 202 }) : Response.json({ error: 'not found' }, { status: 404 });
}
