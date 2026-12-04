// The beginning and end must remain identical to the approved SVG exports.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {duration, frame, gestureStart, settings} from '../ui/brand/motion.js';

assert.deepEqual(settings, {spacing:1, mouthheight:9, lift:5, spread:52, duration:0.8});
assert.equal(duration, 2400);
const wordmark = (await readFile(new URL('../public/brand/wordmark.svg', import.meta.url), 'utf8')).trim();
const symbol = (await readFile(new URL('../public/brand/playful.svg', import.meta.url), 'utf8')).trim();
assert.equal(frame(0), wordmark);
assert.equal(frame(320), wordmark);
assert.equal(frame(duration), symbol);
assert.equal(frame(duration + 500), symbol);
assert.notEqual(frame(720), wordmark);
const reflection = ms => Number(frame(ms).match(/skewX\(-23\)" opacity="([^"]+)"/)[1]);
assert.equal(reflection(gestureStart), 0);
assert.ok(reflection(1780) > 0.9);
assert.equal(reflection(2000), 0);
console.log('PASS approved wordmark, symbol, gesture timing and lens reflection');
