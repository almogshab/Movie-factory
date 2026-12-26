import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scriptToScenes } from '@/lib/script-import';

test('splits paragraphs on blank lines and ---', () => {
  const scenes = scriptToScenes('פסקה אחת\n\nפסקה שתיים\n---\nפסקה שלוש\n');
  assert.deepEqual(scenes.map((s) => s.text), ['פסקה אחת', 'פסקה שתיים', 'פסקה שלוש']);
  assert.ok(scenes.every((s) => s.type === 'text' && s.transition === 'fade'));
  assert.equal(new Set(scenes.map((s) => s.id)).size, 3);
});

test('applies the 2.5 second minimum and 2.5 words per second', () => {
  assert.equal(scriptToScenes('מילה')[0].durationInSeconds, 2.5);
  assert.equal(scriptToScenes(Array(20).fill('מילה').join(' '))[0].durationInSeconds, 8);
});

test('splits a long paragraph by sentences without losing text', () => {
  const sentence = 'אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר.';
  const paragraph = Array(7).fill(sentence).join(' ');
  const scenes = scriptToScenes(paragraph);
  assert.equal(scenes.length, 3);
  assert.ok(scenes.every((s) => s.durationInSeconds <= 12));
  assert.equal(scenes.map((s) => s.text).join(' '), paragraph);
});

test('keeps one over-long sentence whole with its full duration', () => {
  const [scene, ...rest] = scriptToScenes(Array(50).fill('מילה').join(' '));
  assert.equal(rest.length, 0);
  assert.equal(scene.durationInSeconds, 20);
});
