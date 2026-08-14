/**
 * Smoke test for the collection pipeline, without the UI.
 *
 *   pnpm check:pipeline stripe.com
 *
 * Adds the competitor (discovering sources), forces a sweep, and prints what
 * was extracted so you can see whether the normalizer is producing sane text
 * for that site before trusting any diff it reports.
 */
import "dotenv/config";
import { addCompetitor } from "@/lib/competitors";
import { runSweep } from "@/lib/monitor";
import { prisma } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/model";

const target = process.argv[2] ?? "linear.app";
const analyze = process.argv.includes("--analyze");

// Scripts run outside a request, so there is no session — use the first
// workspace in the database, creating a scratch one if the DB is empty.
const workspace =
  (await prisma.workspace.findFirst({ orderBy: { createdAt: "asc" } })) ??
  (await prisma.workspace.create({ data: { name: "CLI scratch workspace", plan: "business" } }));

console.log(`\n▸ Adding ${target} to "${workspace.name}"${analyze ? " (with AI analysis)" : ""}\n`);

const added = await addCompetitor({
  workspaceId: workspace.id,
  plan: workspace.plan,
  domainOrUrl: target,
});
if (!added.ok) {
  console.error(`  failed: ${added.error}`);
  await prisma.$disconnect();
  process.exit(1);
}

console.log(`  ${added.name} — ${added.sourcesAdded} source(s) discovered`);
if (added.note) console.log(`  note: ${added.note}`);

const sources = await prisma.source.findMany({ where: { competitorId: added.competitorId } });
console.log("\n▸ Sources");
for (const s of sources) console.log(`  [${s.kind.padEnd(10)}] ${s.url}`);

console.log("\n▸ Sweep");
const sweep = await runSweep({
  workspaceId: workspace.id,
  competitorId: added.competitorId,
  force: true,
  analyze: analyze && isAiConfigured(),
});
for (const o of sweep.outcomes) {
  console.log(`  ${o.status.padEnd(10)} ${o.url}${o.detail ? `  (${o.detail})` : ""}`);
}
console.log(
  `\n  checked=${sweep.checked} changes=${sweep.changesFound} insights=${sweep.insightsCreated} errors=${sweep.errors}`,
);

const snapshots = await prisma.snapshot.findMany({
  where: { competitorId: added.competitorId },
  include: { source: { select: { kind: true } } },
});

console.log("\n▸ Extraction");
for (const s of snapshots) {
  const signals = JSON.parse(s.signals ?? "{}");
  console.log(`\n  [${s.source.kind}] "${s.title}"`);
  console.log(
    `    words=${signals.wordCount} headings=${signals.headings?.length ?? 0} prices=${JSON.stringify(
      (signals.prices ?? []).slice(0, 5),
    )}`,
  );
  console.log(
    `    text: ${s.text.split("\n").slice(0, 3).join(" ⏐ ").slice(0, 200)}…`,
  );
}

if (analyze) {
  const insights = await prisma.insight.findMany({ where: { competitorId: added.competitorId } });
  console.log(`\n▸ Insights (${insights.length})`);
  for (const i of insights) {
    console.log(`\n  [${i.significance}/5 ${i.category}] ${i.headline}`);
    console.log(`    impact: ${i.summary}`);
    console.log(`    action: ${i.recommendation}`);
  }
}

await prisma.$disconnect();
console.log("");
