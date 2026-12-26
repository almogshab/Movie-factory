import { saveProject } from "@/lib/project-store";
import { VideoProjectConfigSchema } from "@/lib/schema/project";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = VideoProjectConfigSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ errors: parsed.error.issues }, { status: 400 });
  }
  return Response.json(await saveProject(parsed.data), { status: 201 });
}
