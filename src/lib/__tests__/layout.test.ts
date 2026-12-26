import assert from 'node:assert/strict';
import { test } from 'node:test';
import { captionPlacement } from '@/engines/shared';

test('bottom captions stay in the safe area of a vertical video', () => {
  assert.deepEqual(captionPlacement('bottom', '9:16'), { bottom: '20%' });
  assert.deepEqual(captionPlacement('bottom', '16:9'), { bottom: '8%' });
});
