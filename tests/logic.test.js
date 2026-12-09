import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toParagraphs, wordCount, estimateSeconds, formatClock } from '../js/text.js';
import { stepOffset, pxPerSecond, SPEED_MIN, SPEED_MAX } from '../js/scroller.js';
import { rollFromGravity, isLevel } from '../js/level.js';
import { meanLuma, isLowLight } from '../js/light.js';
import {
  addScript, updateScript, removeScript, normalizeSettings, DEFAULT_SETTINGS,
} from '../js/model.js';
import { pickMime } from '../js/mime.js';

test('toParagraphs splits on line breaks and drops blanks', () => {
  assert.deepEqual(toParagraphs('Salam.\r\n\r\n  İkinci sətir \nÜçüncü'), ['Salam.', 'İkinci sətir', 'Üçüncü']);
  assert.deepEqual(toParagraphs('   '), []);
});

test('wordCount counts Azerbaijani words', () => {
  assert.equal(wordCount('Əzələ  böyüməsi üçün yuxu vacibdir'), 5);
  assert.equal(wordCount(''), 0);
});

test('estimateSeconds uses words per minute', () => {
  assert.equal(estimateSeconds('a b c d e f', 120), 3);
});

test('formatClock pads minutes and seconds', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(75.9), '01:15');
});

test('stepOffset advances and clamps to range', () => {
  assert.equal(stepOffset(10, 20, 0.5, 100), 20);
  assert.equal(stepOffset(95, 20, 1, 100), 100);
  assert.equal(stepOffset(5, -20, 1, 100), 0);
});

test('pxPerSecond grows with speed level and is clamped', () => {
  const slow = pxPerSecond(SPEED_MIN, 20);
  const fast = pxPerSecond(SPEED_MAX, 20);
  assert.ok(fast > slow && slow > 0);
  assert.equal(pxPerSecond(99, 20), fast);
  assert.equal(pxPerSecond(-5, 20), slow);
});

test('rollFromGravity is 0 when phone is upright and signed when tilted', () => {
  assert.equal(Math.round(rollFromGravity(0, -9.8)), 0);
  assert.equal(Math.round(rollFromGravity(0, 9.8)), 0);
  assert.equal(Math.round(rollFromGravity(9.8, -9.8)), 45);
  assert.equal(Math.round(rollFromGravity(-9.8, -9.8)), -45);
});

test('isLevel uses tolerance', () => {
  assert.equal(isLevel(1), true);
  assert.equal(isLevel(-3), false);
});

test('meanLuma and isLowLight on RGBA pixels', () => {
  const dark = new Uint8ClampedArray([10, 10, 10, 255, 20, 20, 20, 255]);
  const bright = new Uint8ClampedArray([200, 200, 200, 255]);
  assert.equal(Math.round(meanLuma(dark)), 15);
  assert.equal(isLowLight(meanLuma(dark)), true);
  assert.equal(isLowLight(meanLuma(bright)), false);
});

test('script list helpers never mutate input', () => {
  const list = Object.freeze([]);
  const a = addScript(list, { title: '  Kreatin  ', body: 'Mətn' }, 'id1', 1000);
  assert.equal(list.length, 0);
  assert.equal(a[0].title, 'Kreatin');
  const b = updateScript(a, 'id1', { body: 'Yeni' }, 2000);
  assert.equal(a[0].body, 'Mətn');
  assert.equal(b[0].body, 'Yeni');
  assert.equal(b[0].updatedAt, 2000);
  assert.deepEqual(removeScript(b, 'id1'), []);
});

test('addScript falls back to untitled name', () => {
  const a = addScript([], { title: '', body: '' }, 'x', 1);
  assert.equal(a[0].title, 'Adsız ssenari');
});

test('normalizeSettings clamps bad values and keeps defaults', () => {
  const s = normalizeSettings({ fontSize: 500, speed: 'fast', mirror: true, resolution: '8k' });
  assert.equal(s.fontSize, 40);
  assert.equal(s.speed, DEFAULT_SETTINGS.speed);
  assert.equal(s.mirror, true);
  assert.equal(s.resolution, DEFAULT_SETTINGS.resolution);
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
});

test('pickMime prefers mp4 then webm', () => {
  assert.equal(pickMime((t) => t.startsWith('video/mp4')), 'video/mp4;codecs=avc1,mp4a.40.2');
  assert.equal(pickMime((t) => t === 'video/webm'), 'video/webm');
  assert.equal(pickMime(() => false), '');
});
