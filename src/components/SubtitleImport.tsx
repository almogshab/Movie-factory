'use client';

import { useState } from 'react';
import { parseSubtitles, type CaptionSegment } from '@/lib/subtitles';

export function SubtitleImport({ onImport }: { onImport: (segments: CaptionSegment[]) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');

  function load(content: string) {
    try {
      const segments = parseSubtitles(content);
      onImport(segments);
      setText('');
      setMessage(`יובאו ${segments.length} כתוביות`);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  return (
    <div className='space-y-2'>
      <button className='btn' aria-expanded={open} onClick={() => setOpen(!open)}>ייבא SRT / VTT</button>
      {open && (
        <>
          <p className='text-sm'>הייבוא מחליף את רשימת הכתוביות הנוכחית.</p>
          <label>קובץ
            <input className='field' type='file' accept='.srt,.vtt' onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (file) load(await file.text());
              input.value = '';
            }} />
          </label>
          <label>או הדבקת טקסט<textarea className='field' rows={5} dir='auto' value={text} onChange={(e) => setText(e.target.value)} /></label>
          <button className='btn' disabled={!text.trim()} onClick={() => load(text)}>ייבוא הטקסט</button>
        </>
      )}
      <p role='status'>{message}</p>
    </div>
  );
}
