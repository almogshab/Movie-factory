import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSubtitles } from '@/lib/subtitles';

test('parses SRT with Hebrew, BOM, CRLF and multiple lines', () => {
  const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\nשלום <i>עולם</i>\r\nשורה שנייה\r\n\r\n2\r\n01:00:03,000 --> 01:00:04,000\r\nסוף\r\n';
  assert.deepEqual(parseSubtitles(srt), [
    { start: 1, end: 2.5, text: 'שלום עולם\nשורה שנייה' },
    { start: 3603, end: 3604, text: 'סוף' },
  ]);
});

test('parses WebVTT with header, notes, identifiers, settings and short times', () => {
  const vtt = 'WEBVTT - demo\nKind: captions\n\nNOTE comment\n\nintro\n00:01.000 --> 00:02.000 line:0 align:start\n<v Dana>A &amp; B\n';
  assert.deepEqual(parseSubtitles(vtt), [{ start: 1, end: 2, text: 'A & B' }]);
});

test('rejects malformed input', () => {
  assert.throws(() => parseSubtitles('just text'), /לא תקין/);
  assert.throws(() => parseSubtitles(''), /לא נמצאו/);
  assert.throws(() => parseSubtitles('WEBVTT\n'), /לא נמצאו/);
  assert.throws(() => parseSubtitles('1\n00:00:05,000 --> 00:00:01,000\nx'), /זמן הסיום/);
});
