import { listProjects, loadProject, saveProject } from '@/lib/project-store';
import { createDefaultProjectConfig } from '@/lib/schema/defaults';
import { VideoProjectConfigSchema } from '@/lib/schema/project';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await listProjects());
}

/** An empty body creates a default project; otherwise the body must be a complete project config. */
export async function POST(request: Request) {
  const body = await request.text();
  if (!body) return Response.json(await saveProject(createDefaultProjectConfig()), { status: 201 });
  let input: unknown = null;
  try {
    input = JSON.parse(body);
  } catch {
    // Invalid JSON is reported by the schema below.
  }
  const parsed = VideoProjectConfigSchema.safeParse(input);
  if (!parsed.success) return Response.json({ errors: parsed.error.issues }, { status: 400 });
  if (await loadProject(parsed.data.id)) return Response.json({ error: 'already exists' }, { status: 409 });
  return Response.json(await saveProject({ ...parsed.data, status: 'draft', outputPath: undefined, renderError: undefined }), { status: 201 });
}
