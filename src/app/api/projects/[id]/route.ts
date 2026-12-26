import { loadProject } from "@/lib/project-store";
import { VideoProjectConfigSchema } from "@/lib/schema/project";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = VideoProjectConfigSchema.shape.id.safeParse((await params).id);
  if (!id.success) return Response.json({ error: "invalid id" }, { status: 400 });
  const project = await loadProject(id.data);
  return project ? Response.json(project) : Response.json({ error: "not found" }, { status: 404 });
}
