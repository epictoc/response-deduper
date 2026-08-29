import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { clusterResponses, preview } from './dedupe.ts';
import type { DedupeOptions, ResponseRecord } from './dedupe.ts';

const NEWLINE = String.fromCharCode(10);

export interface CliOptions extends DedupeOptions {
  file: string;
  field: string;
  output: 'summary' | 'json' | 'jsonl';
  outFile: string | null;
}

function parseInteger(value: string | undefined, flag: string): number {
  if (value === undefined) throw new Error(`${flag} requires a value`);
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${flag} must be a positive integer`);
  return parsed;
}

function parseThreshold(value: string | undefined): number {
  if (value === undefined) throw new Error('--threshold requires a value');
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) throw new Error('--threshold must be between 0 and 1');
  return parsed;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    file: '',
    field: 'response',
    bucketSize: 3,
    threshold: 0.82,
    keep: 'first',
    output: 'summary',
    outFile: null,
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--bucket') {
      options.bucketSize = parseInteger(argv[++i], '--bucket');
    } else if (arg === '--threshold') {
      options.threshold = parseThreshold(argv[++i]);
    } else if (arg === '--field') {
      const value = argv[++i];
      if (!value) throw new Error('--field requires a value');
      options.field = value;
    } else if (arg === '--keep') {
      const value = argv[++i];
      if (value !== 'first' && value !== 'longest' && value !== 'last') {
        throw new Error('--keep must be first, longest, or last');
      }
      options.keep = value;
    } else if (arg === '--output') {
      const value = argv[++i];
      if (value !== 'summary' && value !== 'json' && value !== 'jsonl') {
        throw new Error('--output must be summary, json, or jsonl');
      }
      options.output = value;
    } else if (arg === '--out') {
      const value = argv[++i];
      if (!value) throw new Error('--out requires a value');
      options.outFile = value;
    } else if (arg.startsWith('--')) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length !== 1) throw new Error('expected exactly one JSONL file');
  options.file = positional[0];
  return options;
}

export function readRecords(file: string, field: string): ResponseRecord[] {
  const body = readFileSync(file, 'utf8');
  const records: ResponseRecord[] = [];
  body.split(/\r?\n/).forEach((line, lineIndex) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(`invalid JSON on line ${lineIndex + 1}`);
    }
    if (typeof parsed === 'string') {
      records.push({ index: records.length, text: parsed, raw: { response: parsed } });
      return;
    }
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error(`line ${lineIndex + 1} must contain an object or string`);
    }
    const raw = parsed as Record<string, unknown>;
    const value = raw[field] ?? raw.response ?? raw.text;
    if (typeof value !== 'string') {
      throw new Error(`line ${lineIndex + 1} missing string field ${field}`);
    }
    records.push({ index: records.length, text: value, raw });
  });
  return records;
}

function renderSummary(clusters: ReturnType<typeof clusterResponses>, total: number): string {
  const lines = [
    `input: ${total} responses`,
    `buckets: ${clusters.length}`,
    `removed: ${total - clusters.length}`,
  ];
  clusters.forEach((cluster, index) => {
    lines.push(
      `bucket ${index + 1} size=${cluster.members.length} representative=${cluster.representative.index + 1} similarity=${cluster.similarity.toFixed(3)} preview=${JSON.stringify(preview(cluster.representative.text))}`
    );
  });
  return `${lines.join(NEWLINE)}${NEWLINE}`;
}

function renderJson(clusters: ReturnType<typeof clusterResponses>, total: number): string {
  const report = {
    input: total,
    buckets: clusters.length,
    removed: total - clusters.length,
    clusters: clusters.map((cluster, index) => ({
      bucket: index + 1,
      size: cluster.members.length,
      representative: cluster.representative.index + 1,
      similarity: Number(cluster.similarity.toFixed(3)),
      preview: preview(cluster.representative.text),
    })),
  };
  return `${JSON.stringify(report, null, 2)}${NEWLINE}`;
}

function renderJsonl(clusters: ReturnType<typeof clusterResponses>): string {
  return clusters
    .map((cluster, index) => JSON.stringify({
      ...cluster.representative.raw,
      _bucket: index + 1,
      _duplicates: cluster.members.length - 1,
    }))
    .join(NEWLINE) + NEWLINE;
}

export function main(argv: string[] = process.argv.slice(2)): number {
  const options = parseArgs(argv);
  const records = readRecords(options.file, options.field);
  const clusters = clusterResponses(records, options);
  const output = options.output === 'json'
    ? renderJson(clusters, records.length)
    : options.output === 'jsonl'
      ? renderJsonl(clusters)
      : renderSummary(clusters, records.length);
  if (options.outFile) {
    writeFileSync(options.outFile, output, 'utf8');
  } else {
    process.stdout.write(output);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`rdedupe: ${message}${NEWLINE}`);
    process.exitCode = 1;
  }
}
