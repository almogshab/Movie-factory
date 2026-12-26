import { notFound } from 'next/navigation';
import { Editor } from '@/components/Editor';
import { loadProject } from '@/lib/project-store';
import { VideoProjectConfigSchema } from '@/lib/schema/project';
import { recoverInterrupted } from '@/worker';

export const dynamic = 'force-dynamic';

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const id = VideoProjectConfigSchema.shape.id.safeParse((await params).id).data;
  const project = id ? await loadProject(id) : null;
  if (!project) notFound();
  return <Editor key={project.id} initial={await recoverInterrupted(project)} />;
}
