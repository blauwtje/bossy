import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { dedupe } = await import(pathToFileURL(path.join(process.cwd(), 'src/dedupe.js')).href);
const opening = (id, source, size = 'unknown') => ({ id, source, title: 'HR Assistant', company: 'Acme', town: 'Utrecht', size });
const ids = (items) => items.map((item) => item.id).sort();

test('openings from one source that share title, company and town all stay', () => {
  assert.deepEqual(ids(dedupe([opening('s1', 'stagemarkt'), opening('s2', 'stagemarkt')])), ['s1', 's2']);
  assert.deepEqual(ids(dedupe([opening('a1', 'adzuna'), opening('a2', 'adzuna'), opening('a3', 'adzuna')])), ['a1', 'a2', 'a3']);
});

test('the same opening from two sources is still kept once', () => {
  assert.equal(dedupe([opening('a1', 'adzuna'), opening('s1', 'serper')]).length, 1);
  assert.equal(dedupe([opening('a1', 'adzuna'), { ...opening('s1', 'serper'), title: ' hr  assistant ' }]).length, 1);
});

test('a known size from the other source still fills in an unknown one', () => {
  const [kept] = dedupe([opening('a1', 'adzuna'), opening('s1', 'serper', 'scaleup')]);
  assert.equal(kept.size, 'scaleup');
});
