/**
 * Block-level diff between two page snapshots.
 *
 * Web pages reorder content constantly (featured posts, testimonial carousels,
 * A/B variants), so an order-sensitive LCS diff reports churn that isn't a real
 * change. We compare multisets of normalized blocks instead: what text is
 * present now that wasn't before, and vice versa.
 */

export type BlockDiff = {
  added: string[];
  removed: string[];
  /** 0..1 Jaccard overlap of the two block sets. */
  similarity: number;
  /** True when the diff is small enough to be plausibly cosmetic. */
  trivial: boolean;
};

const MAX_REPORTED = 400;

function toBlocks(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** Key used for equality: case- and punctuation-insensitive. */
function key(block: string): string {
  return block
    .toLowerCase()
    .replace(/^#+\s*/, "")
    .replace(/[^\p{L}\p{N}\s%$€£¥.,:/-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function counted(blocks: string[]): Map<string, { count: number; sample: string }> {
  const map = new Map<string, { count: number; sample: string }>();
  for (const b of blocks) {
    const k = key(b);
    if (!k) continue;
    const hit = map.get(k);
    if (hit) hit.count += 1;
    else map.set(k, { count: 1, sample: b });
  }
  return map;
}

export function diffText(before: string, after: string): BlockDiff {
  const beforeMap = counted(toBlocks(before));
  const afterMap = counted(toBlocks(after));

  const added: string[] = [];
  const removed: string[] = [];

  for (const [k, v] of afterMap) {
    const prior = beforeMap.get(k)?.count ?? 0;
    for (let i = 0; i < v.count - prior && added.length < MAX_REPORTED; i++) {
      added.push(v.sample);
    }
  }
  for (const [k, v] of beforeMap) {
    const now = afterMap.get(k)?.count ?? 0;
    for (let i = 0; i < v.count - now && removed.length < MAX_REPORTED; i++) {
      removed.push(v.sample);
    }
  }

  let shared = 0;
  for (const [k, v] of beforeMap) {
    shared += Math.min(v.count, afterMap.get(k)?.count ?? 0);
  }
  const totalBefore = [...beforeMap.values()].reduce((a, b) => a + b.count, 0);
  const totalAfter = [...afterMap.values()].reduce((a, b) => a + b.count, 0);
  const union = totalBefore + totalAfter - shared;
  const similarity = union === 0 ? 1 : shared / union;

  const changedBlocks = added.length + removed.length;
  const trivial =
    changedBlocks === 0 ||
    (similarity > 0.985 && changedBlocks <= 2 && !hasMeaningfulToken([...added, ...removed]));

  return { added, removed, similarity, trivial };
}

/** Numbers, currency and version strings are worth surfacing even in tiny diffs. */
function hasMeaningfulToken(blocks: string[]): boolean {
  return blocks.some((b) =>
    /[$€£¥]|\b\d+(?:\.\d+)?\s?(?:%|USD|EUR|GBP)\b|\bv?\d+\.\d+\b|\b(?:free|trial|beta|launch|new|price|pricing|hiring)\b/i.test(
      b,
    ),
  );
}

/** Compact, human- and model-readable rendering of a diff. */
export function renderDiff(diff: Pick<BlockDiff, "added" | "removed">, limit = 60): string {
  const lines: string[] = [];
  for (const a of diff.added.slice(0, limit)) lines.push(`+ ${a}`);
  if (diff.added.length > limit) lines.push(`+ … ${diff.added.length - limit} more additions`);
  for (const r of diff.removed.slice(0, limit)) lines.push(`- ${r}`);
  if (diff.removed.length > limit) lines.push(`- … ${diff.removed.length - limit} more removals`);
  return lines.join("\n");
}

/** Signal-level comparison, used to give the model concrete before/after facts. */
export function diffLists(before: string[], after: string[]) {
  const b = new Set(before.map((s) => s.toLowerCase()));
  const a = new Set(after.map((s) => s.toLowerCase()));
  return {
    added: after.filter((s) => !b.has(s.toLowerCase())),
    removed: before.filter((s) => !a.has(s.toLowerCase())),
  };
}
