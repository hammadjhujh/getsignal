import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { deleteReportAction } from "@/app/actions";
import { PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { fullDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  const { id } = await params;
  const { workspace } = await requireAuth();

  const report = await prisma.report.findFirst({
    where: { id, workspaceId: workspace.id },
    include: { competitor: { select: { id: true, name: true } } },
  });
  if (!report) notFound();

  return (
    <>
      <PageHeader
        title={report.title}
        subtitle={
          <>
            {report.scope === "landscape" ? "Landscape briefing" : `Competitor briefing`} ·{" "}
            {fullDate(report.periodStart)} → {fullDate(report.periodEnd)} · generated{" "}
            {fullDate(report.createdAt)}
            {report.model ? ` with ${report.model}` : ""}
          </>
        }
        actions={
          <>
            {report.competitor && (
              <Link href={`/competitors/${report.competitor.id}`} className="btn btn-ghost">
                {report.competitor.name}
              </Link>
            )}
            <Link href="/reports" className="btn btn-ghost">
              All reports
            </Link>
            <form action={deleteReportAction.bind(null, report.id)}>
              <SubmitButton className="btn btn-ghost" pendingLabel="…">
                Delete
              </SubmitButton>
            </form>
          </>
        }
      />

      <article className="card prose-report max-w-3xl px-6 py-6">
        <Markdown remarkPlugins={[remarkGfm]}>{report.markdown}</Markdown>
      </article>
    </>
  );
}
