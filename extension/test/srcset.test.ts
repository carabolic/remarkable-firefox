import { expect, test } from 'vitest';
import { pickFromSrcset } from '../src/converter/prepare.ts';

test.each([
  ['a.jpg 400w, b.jpg 1300w, c.jpg 3000w', 'b.jpg'],
  ['a.jpg 400w, b.jpg 800w', 'b.jpg'],
  ['https://cdn.example/w_400,q_80/a.jpg 400w,https://cdn.example/w_1400,q_80/a.jpg 1400w', 'https://cdn.example/w_1400,q_80/a.jpg'],
  ['a.jpg 1x, b.jpg 2x', null],
  ['', null],
])('%s', (srcset, expected) => {
  expect(pickFromSrcset(srcset)).toBe(expected);
});
