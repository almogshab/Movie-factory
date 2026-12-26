import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeTotalDuration, VideoProjectConfigSchema } from '@/lib/schema/project';
import { importProjectJson } from '@/lib/script-import';
import example from '@/lib/schema/example-project.json';

const project = () => VideoProjectConfigSchema.parse(structuredClone(example));

test('example project is valid and durations add up', () => {
  assert.ok(project().scenes.length);
  assert.equal(computeTotalDuration([{ durationInSeconds: 0.1 }, { durationInSeconds: 0.2 }]), 0.3);
});

test('rejects a duplicate scene id', () => {
  const p = project();
  const result = VideoProjectConfigSchema.safeParse({ ...p, scenes: [p.scenes[0], p.scenes[0]] });
  assert.equal(result.success, false);
  assert.match(result.error!.issues[0].message, /כפול/);
});

test('JSON import keeps server fields and recomputes the duration', () => {
  const current = project();
  const incoming = { ...current, id: 'other', status: 'completed', outputPath: '/x.mp4', renderError: 'x', createdAt: '2000-01-01T00:00:00.000Z', durationInSeconds: 999, title: 'חדש' };
  const next = importProjectJson(current, JSON.stringify(incoming));
  assert.equal(next.title, 'חדש');
  for (const key of ['id', 'status', 'outputPath', 'renderError', 'createdAt'] as const) assert.equal(next[key], current[key]);
  assert.equal(next.durationInSeconds, computeTotalDuration(current.scenes));
});

test('JSON import reports clear errors', () => {
  assert.throws(() => importProjectJson(project(), '{oops'), /JSON לא תקין/);
  assert.throws(() => importProjectJson(project(), '{}'), /לא תואם/);
});
