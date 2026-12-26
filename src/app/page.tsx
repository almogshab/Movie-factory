import { redirect } from 'next/navigation';
import { ProjectActions } from '@/components/ProjectActions';
import { RefreshButton } from '@/components/RefreshButton';
import { listProjects, saveProject } from '@/lib/project-store';
import { createDefaultProjectConfig } from '@/lib/schema/defaults';
import { recoverInterrupted } from '@/worker';

export const dynamic = 'force-dynamic';

const STATUS = { draft: 'טיוטה', queued: 'ממתין בתור', rendering: 'מרנדר', completed: 'מוכן', failed: 'שגיאה' };

async function createProject() {
  'use server';
  const project = await saveProject(createDefaultProjectConfig());
  redirect(`/projects/${project.id}`);
}

export default async function Home() {
  const projects = await Promise.all((await listProjects()).map(recoverInterrupted));
  return (
    <main className='mx-auto max-w-5xl px-4 py-10'>
      <header className='mb-8 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#fca311] pb-4'>
        <h1 className='text-4xl font-black'>מפעל הסרטונים</h1>
        <div className='flex items-center gap-2'>
          <RefreshButton />
          <form action={createProject}>
            <button className='btn btn-primary'>פרויקט חדש</button>
          </form>
        </div>
      </header>
      {projects.length === 0 && <p>עדיין אין פרויקטים. לחצו על ״פרויקט חדש״ כדי להתחיל.</p>}
      <ul className='grid gap-4 md:grid-cols-2'>
        {projects.map((p) => (
          <li key={p.id} className='panel space-y-3'>
            <h2 className='text-xl font-bold break-words'>{p.title}</h2>
            <p className='flex flex-wrap gap-2 text-sm'>
              <bdi className='tag'>{p.engine === 'remotion' ? 'Remotion' : 'Hyperframes'}</bdi>
              <bdi className='tag'>{p.aspectRatio}</bdi>
              <span className='tag'>{p.durationInSeconds} שנ׳</span>
              <span className='tag'>{STATUS[p.status]}</span>
            </p>
            <p className='text-sm text-white/70'>
              עודכן {new Date(p.updatedAt).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}
            </p>
            {p.status === 'completed' && p.outputPath && (
              <p className='flex gap-4 text-sm'>
                <a className='underline' href={p.outputPath} target='_blank' rel='noreferrer'>צפייה בסרטון</a>
                <a className='underline' href={p.outputPath} download={`${p.title}.mp4`}>הורד MP4</a>
              </p>
            )}
            <ProjectActions id={p.id} title={p.title} />
          </li>
        ))}
      </ul>
    </main>
  );
}
