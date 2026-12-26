'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Creates through the REST API: Server Actions are rejected behind proxies where Origin and Host differ. */
export function CreateProjectButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/projects', { method: 'POST' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const project: { id: string } = await response.json();
      // Stays busy until the editor replaces this page, so a second click cannot create a duplicate.
      router.push(`/projects/${project.id}`);
    } catch (e) {
      console.error('Project creation failed', e);
      setError('יצירת הפרויקט נכשלה. נסו שוב.');
      setBusy(false);
    }
  }

  return (
    <>
      <button className='btn btn-primary' disabled={busy} onClick={create}>
        {busy ? 'יוצר…' : 'פרויקט חדש'}
      </button>
      {error && <p role='alert' className='text-sm text-red-300'>{error}</p>}
    </>
  );
}
