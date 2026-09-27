# response-deduper

Cluster near-duplicate model responses from JSONL before evaluation or fine-tuning.

## Quick start

```bash
node --experimental-strip-types src/cli.ts responses.jsonl --bucket 3
```

Sample output:

```text
input: 6 responses
buckets: 4
removed: 2
bucket 1 size=2 representative=2 similarity=1.000 preview=The cat sat on the mat.
bucket 2 size=1 representative=1 similarity=1.000 preview=Explain the result briefly.
```

`rdedupe` reads one JSON object per line. The default response field is `response`; use `--field text` for other schemas.

## How it works

1. Normalize text with Unicode NFKC, lowercase, and whitespace folding.
2. Drop fenced code blocks and URLs so boilerplate does not dominate similarity.
3. Tokenize into words and build token n-grams of size `--bucket`.
4. Compare shingle sets with Jaccard similarity and group records at or above `--threshold`.

This is a deterministic, dependency-free baseline for prompt bundles. It does not call an embedding model.

## Options

| Flag | Default | Meaning |
| --- | --- | --- |
| `--bucket` | `3` | Token n-gram size used for shingles |
| `--threshold` | `0.82` | Minimum Jaccard score to join a bucket |
| `--field` | `response` | JSONL field holding response text |
| `--keep` | `first` | Representative policy: `first`, `longest`, or `last` |
| `--output` | `summary` | `summary`, `json`, or `jsonl` |
| `--out` | none | Write output to a file |

Exit code `0` means the file was processed, `1` means input or arguments failed.

## Output formats

- `summary` prints bucket counts and representative previews.
- `json` emits a single report object with bucket metadata.
- `jsonl` emits one representative record per bucket, with `_bucket` and `_duplicates`.

## Project layout

```text
src/dedupe.ts      normalization, shingles, similarity, clustering
src/cli.ts         argument parsing, JSONL reading, output rendering
tests/             node:test coverage for core and CLI parsing
```

## Development

```bash
npm test
npm run check
```

Tests use Node's built-in test runner. No npm packages are required.

## Limitations

Similarity is lexical, so paraphrases with little word overlap stay separate. For semantic deduplication, feed the bucket output into an embedding or model-based scorer. The CLI loads the full JSONL file into memory; split very large inputs before running it.

## License

MIT
