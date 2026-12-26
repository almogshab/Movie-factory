'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function ProjectActions({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(url: string, method: string) {
    setBusy(true);
    const ok = await fetch(url, { method }).then((r) => r.ok, () => false);
    if (!ok) alert('הפעולה נכשלה');
    router.refresh();
    setBusy(false);
  }
  return (
    <div className='flex gap-2'>
      <Link className='btn' href={`/projects/${id}`}>עריכה</Link>
      <button className='btn' disabled={busy} onClick={() => run(`/api/projects/${id}/duplicate`, 'POST')}>שכפול</button>
      <button className='btn' disabled={busy} onClick={() => confirm(`למחוק את "${title}"?`) && run(`/api/projects/${id}`, 'DELETE')}>מחיקה</button>
    </div>
  );
}
