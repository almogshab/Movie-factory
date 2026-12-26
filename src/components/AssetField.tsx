'use client';

import { useState } from 'react';

type Props = { label: string; accept: string; value?: string; onChange: (url?: string) => void };

export function AssetField({ label, accept, value, onChange }: Props) {
  const [status, setStatus] = useState('');
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setStatus('מעלה…');
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/api/assets', { method: 'POST', body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      if (!accept.includes(`${json.kind}/`)) throw new Error('סוג הקובץ לא מתאים לשדה');
      onChange(json.url);
      setStatus('');
    } catch (e) {
      setStatus(`ההעלאה נכשלה: ${(e as Error).message}`);
    }
    input.value = '';
  }
  return (
    <div className='space-y-1'>
      <label>{label} (URL)
        <input className='field' dir='ltr' value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} />
      </label>
      <input type='file' aria-label={`העלאת ${label}`} accept={accept} onChange={(e) => upload(e.target)} />
      <p role='status'>{status}</p>
    </div>
  );
}
