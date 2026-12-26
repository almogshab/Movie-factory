import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

// The store resolves data/ from the working folder at import time, so move first.
const root = process.cwd();
const sandbox = mkdtempSync(path.join(tmpdir(), 'mf-tools-'));
process.chdir(sandbox);
after(() => {
  process.chdir(root);
  rmSync(sandbox, { recursive: true, force: true });
});

const load = async () => ({
  ...(await import('@/lib/project-tools')),
  worker: await import('@/worker'),
  jobs: await import('@/worker/jobs'),
  engines: (await import('@/engines')).engines,
});
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const code = (expected: string) => (e: unknown) => (e as { code?: string }).code === expected;

test('the schema example is accepted by create_project', async () => {
  const { callTool, tools } = await load();
  assert.equal(Object.keys(tools).length, 9);
  const schema = await callTool('get_project_schema');
  assert.ok(schema.createProjectSchema.properties.scenes);
  const { project } = await callTool('create_project', schema.example);
  assert.equal(project.engine, 'hyperframes');
  assert.equal(project.durationInSeconds, 5);
  assert.equal(project.status, 'draft');
  assert.equal((await callTool('get_project', { id: project.id })).project.title, schema.example.title);
});

test('update_project merges nested fields, replaces scenes and removes with null', async () => {
  const { callTool } = await load();
  const { project } = await callTool('create_project', { title: 'א', audio: { musicUrl: 'https://example.com/a.mp3' } });
  const changes = {
    engine: 'hyperframes', aspectRatio: '1:1', fps: 60, theme: { accentColor: '#000000' },
    audio: { musicUrl: null }, captions: { style: { fontSize: 60 } },
    scenes: [{ type: 'text', text: 'x', durationInSeconds: 1.5 }],
  };
  const next = (await callTool('update_project', { id: project.id, changes })).project;
  assert.equal(next.fps, 60);
  assert.equal(next.theme.accentColor, '#000000');
  assert.equal(next.theme.textColor, project.theme.textColor);
  assert.equal(next.audio.musicUrl, undefined);
  assert.equal(next.audio.musicVolume, project.audio.musicVolume);
  assert.equal(next.captions.style.color, project.captions.style.color);
  assert.equal(next.durationInSeconds, 1.5);
  assert.ok(next.scenes[0].id);
});

test('rejects traversal ids, server fields, local paths and invalid scenes', async () => {
  const { callTool } = await load();
  for (const name of ['get_project', 'delete_project', 'duplicate_project', 'render_project']) {
    await assert.rejects(callTool(name, { id: '../../outside' }), code('invalid_input'));
  }
  await assert.rejects(callTool('get_render_status', { jobId: '../x.00000000' }), code('invalid_input'));
  await assert.rejects(callTool('create_project', { title: 'x', status: 'completed' }), code('invalid_input'));
  for (const url of ['file:///tmp/a.png', '/tmp/a.png', '/api/assets/../../x.png', 'ftp://example.com/a.png']) {
    await assert.rejects(callTool('create_project', { title: 'x', scenes: [{ type: 'image', assetUrl: url, durationInSeconds: 1 }] }), code('invalid_input'));
  }
  await assert.rejects(callTool('create_project', { title: 'x', scenes: [{ type: 'image', durationInSeconds: 1 }] }), code('invalid_input'));
  await assert.rejects(callTool('get_project', { id: 'missing' }), code('not_found'));
  await assert.rejects(callTool('nope'), code('not_found'));
  await assert.rejects(callTool('toString'), code('not_found'));
});

test('duplicate, list and delete', async () => {
  const { callTool } = await load();
  const { project } = await callTool('create_project', { title: 'מקור' });
  const copy = (await callTool('duplicate_project', { id: project.id })).project;
  assert.notEqual(copy.id, project.id);
  assert.ok((await callTool('list_projects')).projects.some((p: { id: string }) => p.id === copy.id));
  await callTool('delete_project', { id: copy.id });
  await assert.rejects(callTool('get_project', { id: copy.id }), code('not_found'));
});

test('render_project queues a job and get_render_status reports the result', { skip: !hasFfmpeg }, async (t) => {
  const { callTool, worker, engines } = await load();
  t.mock.method(engines.remotion, 'render', async (_config: unknown, output: string) => writeFile(output, 'video'));
  t.mock.method(engines.hyperframes, 'render', async () => { throw new Error('boom'); });
  const { project } = await callTool('create_project', { title: 'רינדור' });

  const started = await callTool('render_project', { id: project.id });
  assert.match(started.jobId, /\./);
  await worker.drainRenderQueue();
  const done = await callTool('get_render_status', { jobId: started.jobId });
  assert.equal(done.status, 'completed');
  assert.equal(done.progressPercent, 100);
  assert.equal(await readFile(done.output.file, 'utf8'), 'video');

  await callTool('update_project', { id: project.id, changes: { engine: 'hyperframes' } });
  const second = await callTool('render_project', { id: project.id });
  await worker.drainRenderQueue();
  const failed = await callTool('get_render_status', { id: project.id });
  assert.equal(failed.jobId, second.jobId);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /boom/);
  await assert.rejects(callTool('get_render_status', { jobId: started.jobId }), code('not_found'));
});

test('a render owned by another live process is left alone, a dead one is marked failed', async () => {
  const { callTool, jobs } = await load();
  const store = await import('@/lib/project-store');
  const { project } = await callTool('create_project', { title: 'תהליך אחר' });
  await store.updateProject(project.id, (p) => ({ ...p, status: 'rendering' }));
  const job = { jobId: `${project.id}.abcdef01`, projectId: project.id, pid: process.ppid, state: 'rendering' as const, progress: 0.4, heartbeatAt: Date.now() };
  await jobs.writeJob(job);
  assert.equal((await callTool('get_render_status', { id: project.id })).progressPercent, 40);
  await jobs.writeJob({ ...job, pid: 2 ** 22 + 12345 });
  assert.equal((await callTool('get_render_status', { id: project.id })).status, 'failed');
});
