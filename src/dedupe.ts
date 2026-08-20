export type KeepPolicy = 'first' | 'longest' | 'last';

export interface ResponseRecord {
  index: number;
  text: string;
  raw: Record<string, unknown>;
}

export interface DedupeOptions {
  bucketSize: number;
  threshold: number;
  keep: KeepPolicy;
}

export interface Cluster {
  representative: ResponseRecord;
  members: ResponseRecord[];
  similarity: number;
}

const WORD_RE = /[\p{L}\p{N}]+/gu;

export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeText(input).match(WORD_RE) ?? [];
}

export function buildShingles(tokens: string[], bucketSize: number): Set<string> {
  const size = Math.max(1, Math.floor(bucketSize));
  if (tokens.length === 0) return new Set<string>();
  if (tokens.length <= size) return new Set<string>([tokens.join(' ')]);
  const shingles = new Set<string>();
  for (let i = 0; i <= tokens.length - size; i += 1) {
    shingles.add(tokens.slice(i, i + size).join(' '));
  }
  return shingles;
}

export function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) return 1;
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  for (const item of small) {
    if (large.has(item)) shared += 1;
  }
  return shared / (left.size + right.size - shared);
}

function chooseRepresentative(members: ResponseRecord[], keep: KeepPolicy): ResponseRecord {
  if (keep === 'longest') {
    return [...members].sort((a, b) => b.text.length - a.text.length || a.index - b.index)[0];
  }
  if (keep === 'last') return members[members.length - 1];
  return members[0];
}

export function clusterResponses(records: ResponseRecord[], options: DedupeOptions): Cluster[] {
  const candidates = records.map((record) => ({
    record,
    shingles: buildShingles(tokenize(record.text), options.bucketSize),
  }));
  const buckets: Array<{ anchor: Set<string>; members: ResponseRecord[]; score: number }> = [];

  for (const candidate of candidates) {
    let bestIndex = -1;
    let bestScore = 0;
    for (let i = 0; i < buckets.length; i += 1) {
      const score = jaccard(candidate.shingles, buckets[i].anchor);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    if (bestIndex >= 0 && bestScore >= options.threshold) {
      buckets[bestIndex].members.push(candidate.record);
      buckets[bestIndex].score = Math.min(buckets[bestIndex].score, bestScore);
    } else {
      buckets.push({ anchor: candidate.shingles, members: [candidate.record], score: 1 });
    }
  }

  return buckets.map((bucket) => ({
    representative: chooseRepresentative(bucket.members, options.keep),
    members: bucket.members,
    similarity: bucket.members.length === 1 ? 1 : bucket.score,
  }));
}

export function preview(text: string, maxLength = 80): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length <= maxLength ? compact : `${compact.slice(0, maxLength - 3)}...`;
}
