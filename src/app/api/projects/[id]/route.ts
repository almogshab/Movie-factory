import { deleteProject, loadProject, updateProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';
import { recoverInterrupted } from '@/worker';

type Context = { params: Promise<{ id: string }> };
const readId = async ({ params }: Context) => VideoProjectConfigSchema.shape.id.safeParse((await params).id).data;
const notFound = () => Response.json({ error: 'not found' }, { status: 404 });

export async function GET(_request: Request, context: Context) {
  const id = await readId(context);
  const project = id ? await loadProject(id) : null;
  return project ? Response.json(await recoverInterrupted(project)) : notFound();
}

export async function PUT(request: Request, context: Context) {
  const id = await readId(context);
  const existing = id ? await loadProject(id) : null;
  if (!existing) return notFound();
  const parsed = VideoProjectConfigSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: parsed.error.issues }, { status: 400 });
  if (parsed.data.id !== id) return Response.json({ error: 'id mismatch' }, { status: 400 });
  // Render state belongs to the server: an editor holding stale values must not overwrite it.
  const saved = await updateProject(existing.id, ({ createdAt, status, outputPath, renderError }) => ({ ...parsed.data, createdAt, status, outputPath, renderError }));
  return saved ? Response.json(saved) : notFound();
}

export async function DELETE(_request: Request, context: Context) {
  const id = await readId(context);
  return id && (await deleteProject(id)) ? new Response(null, { status: 204 }) : notFound();
}
