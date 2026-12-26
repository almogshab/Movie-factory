'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AspectRatioSchema, computeTotalDuration, FpsSchema, VideoProjectConfigSchema, type Scene, type VideoProjectConfig as Config } from '@/lib/schema/project';
import { AssetField } from './AssetField';
import { EnginePicker } from './EnginePicker';
import { ImportPanel } from './ImportPanel';
import { Preview } from './Preview';
import { SubtitleImport } from './SubtitleImport';

const FONTS = ['Heebo', 'Rubik', 'Assistant', 'Arial', 'Georgia'].map((f) => `${f}, Arial, sans-serif`);
const SCENE_TYPES = { text: 'טקסט', image: 'תמונה', video: 'וידאו' };
const RENDER_STATUS = { draft: 'טיוטה', queued: 'ממתין בתור', rendering: 'מרנדר', completed: 'מוכן', failed: 'שגיאה' };
const renderState = ({ status, outputPath, renderError, updatedAt }: Config) => ({ status, outputPath, renderError, updatedAt });

export function Editor({ initial }: { initial: Config }) {
  const router = useRouter();
  const [project, setProject] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [selected, setSelected] = useState(initial.scenes[0].id);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  // Bumped on every reload from disk, so the preview restarts with the new content.
  const [revision, setRevision] = useState(0);
  // Server-owned state is kept apart from the edited project, so polling never discards edits.
  const [render, setRender] = useState(() => renderState(initial));
  const [renderMessage, setRenderMessage] = useState('');
  const rendering = render.status === 'queued' || render.status === 'rendering';
  const dirty = JSON.stringify(project) !== saved;
  const index = Math.max(0, project.scenes.findIndex((s) => s.id === selected));
  const { theme, audio, captions, scenes } = project;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!rendering) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const next: Config | null = await fetch(`/api/projects/${initial.id}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (stopped) return;
      if (next) setRender(renderState(next));
      timer = setTimeout(poll, 2000);
    };
    timer = setTimeout(poll, 2000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [rendering, initial.id]);

  async function createVideo() {
    setBusy(true);
    setRenderMessage('');
    if (!dirty || (await save())) {
      const res = await fetch(`/api/projects/${project.id}/render`, { method: 'POST' }).catch(() => null);
      const body = await res?.json().catch(() => null);
      if (res?.status === 202) setRender(renderState(body));
      else setRenderMessage(`לא ניתן להתחיל רינדור: ${body?.error ?? 'אין תקשורת עם השרת'}`);
    }
    setBusy(false);
  }

  const patch = (p: Partial<Config>) => setProject((c) => ({ ...c, ...p }));
  const patchTheme = (p: Partial<Config['theme']>) => setProject((c) => ({ ...c, theme: { ...c.theme, ...p } }));
  const patchAudio = (p: Partial<Config['audio']>) => setProject((c) => ({ ...c, audio: { ...c.audio, ...p } }));
  const patchCaptions = (p: Partial<Config['captions']>) => setProject((c) => ({ ...c, captions: { ...c.captions, ...p } }));
  const setScenes = (fn: (s: Scene[]) => Scene[]) =>
    setProject((c) => {
      const next = fn(c.scenes);
      return { ...c, scenes: next, durationInSeconds: computeTotalDuration(next) };
    });
  const patchScene = (id: string, p: Partial<Scene>) => setScenes((list) => list.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const patchSegment = (i: number, p: Partial<Config['captions']['segments'][number]>) =>
    patchCaptions({ segments: captions.segments.map((s, n) => (n === i ? { ...s, ...p } : s)) });

  function move(i: number, step: number) {
    setScenes((list) => {
      const next = [...list];
      [next[i], next[i + step]] = [next[i + step], next[i]];
      return next;
    });
  }

  function addScene() {
    const id = `s${Date.now().toString(36)}`;
    setScenes((list) => [...list, { id, type: 'text', text: 'סצנה חדשה', durationInSeconds: 3, transition: 'fade' }]);
    setSelected(id);
  }

  async function save() {
    const check = VideoProjectConfigSchema.safeParse(project);
    if (!check.success) {
      const issue = check.error.issues[0];
      const [root, n] = issue.path;
      const where = root === 'scenes' ? `סצנה ${Number(n) + 1}: ` : root === 'captions' && typeof issue.path[2] === 'number' ? `כתובית ${issue.path[2] + 1}: ` : '';
      setStatus(`לא נשמר. ${where}${issue.message}`);
      return false;
    }
    const sent = JSON.stringify(project);
    setStatus('שומר…');
    const ok = await fetch(`/api/projects/${project.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: sent }).then((r) => r.ok, () => false);
    if (ok) setSaved(sent);
    setStatus(ok ? 'נשמר ✓' : 'השמירה נכשלה. נסו שוב.');
    return ok;
  }

  // Picks up changes made outside this page, for example by an AI client over MCP.
  async function reload() {
    if (dirty && !confirm('יש שינויים שלא נשמרו. לטעון מהדיסק ולדרוס אותם?')) return;
    setBusy(true);
    setStatus('טוען…');
    const next: Config | null = await fetch(`/api/projects/${project.id}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (next) {
      setProject(next);
      setSaved(JSON.stringify(next));
      setRender(renderState(next));
      setRenderMessage('');
      setSelected((id) => (next.scenes.some((s) => s.id === id) ? id : next.scenes[0].id));
      setRevision((n) => n + 1);
    }
    setStatus(next ? 'נטען מהדיסק ✓' : 'הטעינה נכשלה. ייתכן שהפרויקט נמחק.');
    setBusy(false);
  }

  async function duplicate() {
    setBusy(true);
    if (!dirty || (await save())) {
      const res = await fetch(`/api/projects/${project.id}/duplicate`, { method: 'POST' }).catch(() => null);
      if (res?.ok) router.push(`/projects/${(await res.json()).id}`);
      else setStatus('השכפול נכשל');
    }
    setBusy(false);
  }

  return (
    <main className='mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-2'>
      <div className='order-2 space-y-4 lg:order-1'>
        <Link href='/' className='underline'>חזרה לכל הפרויקטים</Link>
        <section className='panel space-y-4'>
          <label>שם הסרטון<input className='field' value={project.title} maxLength={200} onChange={(e) => patch({ title: e.target.value })} /></label>
          <EnginePicker value={project.engine} onChange={(engine) => patch({ engine })} />
          <div className='grid grid-cols-2 gap-3'>
            <label>יחס מסך
              <select className='field' value={project.aspectRatio} onChange={(e) => patch({ aspectRatio: AspectRatioSchema.parse(e.target.value) })}>
                {AspectRatioSchema.options.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label>FPS
              <select className='field' value={project.fps} onChange={(e) => patch({ fps: FpsSchema.parse(Number(e.target.value)) })}>
                {[24, 30, 60].map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
          </div>
        </section>

        <ImportPanel
          project={project}
          onScenes={(added, replace) => { setScenes((list) => (replace ? added : [...list, ...added])); setSelected(added[0].id); }}
          onProject={(next) => { setProject(next); setSelected(next.scenes[0].id); }}
        />

        <section className='panel space-y-3'>
          <h2 className='font-bold'>עיצוב</h2>
          <div className='flex flex-wrap gap-4'>
            {([['backgroundColor', 'רקע'], ['textColor', 'טקסט'], ['accentColor', 'הדגשה']] as const).map(([key, label]) => (
              <label key={key} className='flex items-center gap-2'>{label}<input type='color' value={theme[key]} onChange={(e) => patchTheme({ [key]: e.target.value })} /></label>
            ))}
          </div>
          <label>פונט
            <select className='field' value={theme.fontFamily} onChange={(e) => patchTheme({ fontFamily: e.target.value })}>
              {[...new Set([theme.fontFamily, ...FONTS])].map((f) => <option key={f} value={f}>{f.split(',')[0]}</option>)}
            </select>
          </label>
        </section>

        <section className='panel space-y-3'>
          <h2 className='font-bold'>סצנות (משך כולל: {project.durationInSeconds} שנ׳)</h2>
          {scenes.map((s, i) => (
            <fieldset key={s.id} onFocus={() => setSelected(s.id)} className={`space-y-2 border-2 p-3 ${i === index ? 'border-[#fca311]' : 'border-white/20'}`}>
              <div className='flex flex-wrap gap-2'>
                <button className='btn' aria-pressed={i === index} onClick={() => setSelected(s.id)}>סצנה {i + 1}</button>
                <button className='btn' disabled={i === 0} onClick={() => move(i, -1)}>למעלה</button>
                <button className='btn' disabled={i === scenes.length - 1} onClick={() => move(i, 1)}>למטה</button>
                <button className='btn' disabled={scenes.length === 1} onClick={() => setScenes((l) => l.filter((x) => x.id !== s.id))}>מחיקה</button>
              </div>
              <div className='grid grid-cols-3 gap-2'>
                <label>סוג
                  <select className='field' value={s.type} onChange={(e) => patchScene(s.id, { type: e.target.value as Scene['type'], assetUrl: undefined })}>
                    {Object.entries(SCENE_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
                <label>משך (שנ׳)<input className='field' type='number' min={0.1} step={0.5} value={s.durationInSeconds || ''} onChange={(e) => patchScene(s.id, { durationInSeconds: Number(e.target.value) })} /></label>
                <label>מעבר
                  <select className='field' value={s.transition} onChange={(e) => patchScene(s.id, { transition: e.target.value as Scene['transition'] })}>
                    {['none', 'fade', 'slide', 'zoom'].map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
              </div>
              <label>טקסט<textarea className='field' value={s.text ?? ''} onChange={(e) => patchScene(s.id, { text: e.target.value })} /></label>
              {s.type !== 'text' && <AssetField key={s.type} label={SCENE_TYPES[s.type]} accept={s.type === 'image' ? 'image/png,image/jpeg,image/gif,image/webp' : 'video/mp4,video/webm'} value={s.assetUrl} onChange={(assetUrl) => patchScene(s.id, { assetUrl })} />}
            </fieldset>
          ))}
          <button className='btn' onClick={addScene}>הוספת סצנה</button>
        </section>

        <section className='panel space-y-3'>
          <h2 className='font-bold'>אודיו</h2>
          {([['voiceoverUrl', 'voiceoverVolume', 'קריינות'], ['musicUrl', 'musicVolume', 'מוזיקת רקע']] as const).map(([url, vol, label]) => (
            <div key={url} className='space-y-1'>
              <AssetField label={label} accept='audio/mpeg,audio/wav,audio/ogg,audio/mp4' value={audio[url]} onChange={(v) => patchAudio({ [url]: v })} />
              <label>עוצמה {audio[vol]}<input type='range' className='w-full' min={0} max={1} step={0.05} value={audio[vol]} onChange={(e) => patchAudio({ [vol]: Number(e.target.value) })} /></label>
              {audio[url] && <audio controls src={audio[url]} ref={(el) => { if (el) el.volume = audio[vol]; }} />}
            </div>
          ))}
        </section>

        <section className='panel space-y-3'>
          <label className='flex gap-2 font-bold'><input type='checkbox' role='switch' checked={captions.enabled} onChange={(e) => patchCaptions({ enabled: e.target.checked })} />כתוביות</label>
          <div className='grid grid-cols-3 gap-2'>
            <label>מיקום
              <select className='field' value={captions.position} onChange={(e) => patchCaptions({ position: e.target.value as Config['captions']['position'] })}>
                <option value='top'>למעלה</option><option value='center'>במרכז</option><option value='bottom'>למטה</option>
              </select>
            </label>
            <label>גודל פונט<input className='field' type='number' min={1} value={captions.style.fontSize || ''} onChange={(e) => patchCaptions({ style: { ...captions.style, fontSize: Number(e.target.value) } })} /></label>
            <label>צבע<input className='field' type='color' value={captions.style.color} onChange={(e) => patchCaptions({ style: { ...captions.style, color: e.target.value } })} /></label>
          </div>
          <SubtitleImport onImport={(segments) => patchCaptions({ segments, enabled: true })} />
          {captions.segments.map((c, i) => (
            <div key={i} className='flex items-end gap-2'>
              <label className='grow'>טקסט<textarea className='field' rows={c.text.split('\n').length} value={c.text} onChange={(e) => patchSegment(i, { text: e.target.value })} /></label>
              {([['start', 'התחלה'], ['end', 'סיום']] as const).map(([key, label]) => (
                <label key={key} className='w-20'>{label}<input className='field' type='number' min={0} step={0.1} value={c[key]} onChange={(e) => patchSegment(i, { [key]: Number(e.target.value) })} /></label>
              ))}
              <button className='btn' onClick={() => patchCaptions({ segments: captions.segments.filter((_, n) => n !== i) })}>מחיקה</button>
            </div>
          ))}
          <button className='btn' onClick={() => { const start = captions.segments.at(-1)?.end ?? 0; patchCaptions({ segments: [...captions.segments, { start, end: start + 2, text: 'כתובית' }] }); }}>הוספת כתובית</button>
        </section>
      </div>

      <aside className='order-1 space-y-3 lg:sticky lg:top-4 lg:order-2 lg:self-start'>
        <Preview key={`${scenes[index].id}-${revision}`} project={project} index={index} />
        <div className='flex flex-wrap gap-2'>
          <button className='btn btn-primary' disabled={busy} onClick={async () => { setBusy(true); await save(); setBusy(false); }}>שמור שינויים</button>
          <button className='btn' disabled={busy} onClick={duplicate}>שכפל פרויקט</button>
          <button className='btn text-sm' disabled={busy} onClick={reload}>רענן מהדיסק</button>
        </div>
        <p role='status'>{dirty && (status.endsWith('✓') || !status) ? 'יש שינויים שלא נשמרו' : status}</p>
        <section className='panel space-y-3'>
          <button className='btn btn-primary w-full py-3 text-lg' disabled={busy || rendering} onClick={createVideo}>צור סרטון (MP4)</button>
          <p aria-live='polite'>סטטוס: <strong>{RENDER_STATUS[render.status]}</strong></p>
          {render.status === 'failed' && <p role='alert' className='break-words text-red-300'>{render.renderError}</p>}
          {renderMessage && <p role='alert' className='break-words text-red-300'>{renderMessage}</p>}
          {render.status === 'completed' && render.outputPath && (
            <>
              <video key={render.updatedAt} className='mx-auto max-h-[60vh] w-full' controls playsInline preload='metadata' src={`${render.outputPath}?v=${encodeURIComponent(render.updatedAt)}`} />
              <a className='btn inline-block' href={render.outputPath} download={`${project.title}.mp4`}>הורד MP4</a>
            </>
          )}
        </section>
      </aside>
    </main>
  );
}
