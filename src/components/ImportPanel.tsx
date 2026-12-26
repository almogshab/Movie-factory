'use client';

import { useState } from 'react';
import { importProjectJson, scriptToScenes } from '@/lib/script-import';
import type { Scene, VideoProjectConfig } from '@/lib/schema/project';

type Props = {
  project: VideoProjectConfig;
  onScenes: (scenes: Scene[], replace: boolean) => void;
  onProject: (project: VideoProjectConfig) => void;
};

export function ImportPanel({ project, onScenes, onProject }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'script' | 'json'>('script');
  const [script, setScript] = useState('');
  const [json, setJson] = useState('');
  const [replace, setReplace] = useState(false);
  const [message, setMessage] = useState('');

  function addScript() {
    const scenes = scriptToScenes(script);
    if (!scenes.length) return setMessage('אין טקסט לייבוא');
    onScenes(scenes, replace);
    setScript('');
    setMessage(`יובאו ${scenes.length} סצנות. לחצו "שמור שינויים" לשמירה.`);
  }

  function loadJson() {
    try {
      onProject(importProjectJson(project, json));
      setMessage('הפרויקט יובא. לחצו "שמור שינויים" לשמירה.');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  return (
    <section className='panel space-y-3'>
      <button className='btn btn-primary w-full' aria-expanded={open} onClick={() => setOpen(!open)}>ייבוא מהיר מ-AI</button>
      {open && (
        <>
          <div role='tablist' className='flex gap-2'>
            {([['script', 'תסריט'], ['json', 'JSON']] as const).map(([key, label]) => (
              <button key={key} role='tab' aria-selected={tab === key} className={`btn ${tab === key ? 'btn-primary' : ''}`} onClick={() => { setTab(key); setMessage(''); }}>{label}</button>
            ))}
          </div>
          {tab === 'script' ? (
            <div className='space-y-2'>
              <label>הדביקו תסריט (שורה ריקה או --- בין סצנות)
                <textarea className='field' rows={8} dir='auto' value={script} onChange={(e) => setScript(e.target.value)} />
              </label>
              <div className='flex flex-wrap gap-4'>
                <label className='flex gap-2'><input type='radio' name='import-mode' checked={!replace} onChange={() => setReplace(false)} />הוסף לסוף</label>
                <label className='flex gap-2'><input type='radio' name='import-mode' checked={replace} onChange={() => setReplace(true)} />החלף סצנות קיימות</label>
              </div>
              <button className='btn' disabled={!script.trim()} onClick={addScript}>ייבוא סצנות</button>
            </div>
          ) : (
            <div className='space-y-2'>
              <label>JSON של הפרויקט
                <textarea className='field font-mono text-sm' rows={10} dir='ltr' value={json} onChange={(e) => setJson(e.target.value)} />
              </label>
              <div className='flex flex-wrap gap-2'>
                <button className='btn' disabled={!json.trim()} onClick={loadJson}>ייבוא JSON</button>
                <button className='btn' onClick={() => { setJson(JSON.stringify(project, null, 2)); setMessage('ה-JSON של הפרויקט מוצג. אפשר להעתיק אותו.'); }}>ייצוא JSON</button>
              </div>
            </div>
          )}
          <p role='status' className='break-words'>{message}</p>
        </>
      )}
    </section>
  );
}
