'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

/** Re-reads the project files, for changes made outside this page. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button className='btn text-sm' disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      {pending ? 'מרענן…' : 'רענן מהדיסק'}
    </button>
  );
}
