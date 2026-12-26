import { loadProject } from '@/lib/project-store';
import { checkRenderable } from '@/lib/render-preflight';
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

  const problem = await checkRenderable(project);
  if (problem) return Response.json({ error: problem.message }, { status: problem.status });

  const { project: queued } = await enqueueRender(project);
  return queued ? Response.json(queued, { status: 202 }) : Response.json({ error: 'not found' }, { status: 404 });
}
