import { duplicateProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = VideoProjectConfigSchema.shape.id.safeParse((await params).id).data;
  const copy = id ? await duplicateProject(id) : null;
  return copy ? Response.json(copy, { status: 201 }) : Response.json({ error: 'not found' }, { status: 404 });
}
