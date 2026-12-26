import { listProjects, loadProject, saveProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await listProjects());
}

export async function POST(request: Request) {
  const parsed = VideoProjectConfigSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: parsed.error.issues }, { status: 400 });
  if (await loadProject(parsed.data.id)) return Response.json({ error: 'already exists' }, { status: 409 });
  return Response.json(await saveProject({ ...parsed.data, status: 'draft', outputPath: undefined, renderError: undefined }), { status: 201 });
}
