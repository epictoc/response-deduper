import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShingles, clusterResponses, jaccard, normalizeText, tokenize } from '../src/dedupe.ts';
import type { ResponseRecord } from '../src/dedupe.ts';

function record(index: number, text: string): ResponseRecord {
  return { index, text, raw: { response: text } };
}

test('normalizes whitespace and fenced blocks', () => {
  assert.equal(normalizeText('Hello   ```js\nconst x = 1;\n``` World'), 'hello world');
});

test('tokenizes unicode words', () => {
  assert.deepEqual(tokenize('Café déjà-vu 42'), ['café', 'déjà', 'vu', '42']);
});

test('builds token shingles', () => {
  assert.deepEqual([...buildShingles(['a', 'b', 'c', 'd'], 3)], ['a b c', 'b c d']);
});

test('computes jaccard overlap', () => {
  assert.equal(jaccard(new Set(['a', 'b']), new Set(['b', 'c'])), 1 / 3);
});

test('clusters near duplicate responses', () => {
  const records = [
    record(0, 'The cat sat on the mat.'),
    record(1, 'the cat sat on a mat'),
    record(2, 'weather report for tomorrow'),
  ];
  const clusters = clusterResponses(records, { bucketSize: 3, threshold: 0.3, keep: 'first' });
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].members.length, 2);
  assert.equal(clusters[0].representative.index, 0);
});

test('returns no buckets for empty input', () => {
  assert.deepEqual(clusterResponses([], { bucketSize: 3, threshold: 0.8, keep: 'first' }), []);
});
