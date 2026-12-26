import { deleteProject, loadProject, saveProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';

type Context = { params: Promise<{ id: string }> };
const readId = async ({ params }: Context) => VideoProjectConfigSchema.shape.id.safeParse((await params).id).data;
const notFound = () => Response.json({ error: 'not found' }, { status: 404 });

export async function GET(_request: Request, context: Context) {
  const id = await readId(context);
  const project = id ? await loadProject(id) : null;
  return project ? Response.json(project) : notFound();
}

export async function PUT(request: Request, context: Context) {
  const id = await readId(context);
  const existing = id ? await loadProject(id) : null;
  if (!existing) return notFound();
  const parsed = VideoProjectConfigSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: parsed.error.issues }, { status: 400 });
  if (parsed.data.id !== id) return Response.json({ error: 'id mismatch' }, { status: 400 });
  return Response.json(await saveProject({ ...parsed.data, createdAt: existing.createdAt }));
}

export async function DELETE(_request: Request, context: Context) {
  const id = await readId(context);
  return id && (await deleteProject(id)) ? new Response(null, { status: 204 }) : notFound();
}
