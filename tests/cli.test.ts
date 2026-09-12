import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/cli.ts';

test('parses defaults for the response field', () => {
  const options = parseArgs(['responses.jsonl']);
  assert.equal(options.file, 'responses.jsonl');
  assert.equal(options.bucketSize, 3);
  assert.equal(options.threshold, 0.82);
  assert.equal(options.output, 'summary');
});

test('parses bucket, threshold, and output flags', () => {
  const options = parseArgs(['responses.jsonl', '--bucket', '5', '--threshold', '0.6', '--output', 'jsonl']);
  assert.equal(options.bucketSize, 5);
  assert.equal(options.threshold, 0.6);
  assert.equal(options.output, 'jsonl');
});

test('rejects unknown flags', () => {
  assert.throws(() => parseArgs(['responses.jsonl', '--nope']), /unknown flag/);
});
