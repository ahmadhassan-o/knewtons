// Feedback detail. Two-column layout — content on the left, status +
// admin notes on the right. Status changes + notes save through tRPC
// and call router.refresh() so the resolver/sidebar metadata stays in
// sync without a full reload.
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { format, formatDistanceToNow } from "date-fns";
import { ArrowLeft, Calendar, ExternalLink, Globe, Monitor } from "lucide-react";
import { db } from "@/db";
import { feedback } from "@/db/schema/feedback";
import { users } from "@/db/schema/auth";
import { institutions } from "@/db/schema/institutions";
import { Button } from "@/components/ui/button";
import {
  TypeBadge,
  StatusPill,
  SeverityPill,
  TYPE_META,
  type FeedbackType,
  type FeedbackStatus,
  type FeedbackSeverity,
} from "@/components/admin/feedback-badges";
import { FeedbackDetailActions } from "@/components/admin/feedback-detail-actions";
import { FeedbackScreenshots } from "@/components/admin/feedback-screenshots";
import { parseBrowser, parseOs } from "@/lib/parse-user-agent";

function fmtFull(d: Date | null | undefined): string {
  if (!d) return "—";
  return format(d, "PPP p");
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return "?";
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export default async function FeedbackDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [row] = await db
    .select({
      feedback,
      submitter: {
        id: users.id,
        name: users.name,
        email: users.email,
        image: users.image,
      },
      institution: {
        id: institutions.id,
        name: institutions.name,
        slug: institutions.slug,
      },
    })
    .from(feedback)
    .leftJoin(users, eq(users.id, feedback.userId))
    .leftJoin(institutions, eq(institutions.id, feedback.institutionId))
    .where(eq(feedback.id, id))
    .limit(1);
  if (!row) notFound();

  let resolver: { id: string; name: string; email: string } | null = null;
  if (row.feedback.resolvedByUserId) {
    const [r] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, row.feedback.resolvedByUserId))
      .limit(1);
    resolver = r ?? null;
  }

  const f = row.feedback;
  const type = f.type as FeedbackType;
  const status = f.status as FeedbackStatus;
  const severity = (f.severity ?? null) as FeedbackSeverity | null;
  const TypeIcon = TYPE_META[type].icon;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/feedback"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary-600"
        >
          <ArrowLeft className="size-3.5" /> All feedback
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* Title + badges */}
          <header className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-700">
                <TypeIcon className="size-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                  {f.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <TypeBadge type={type} />
                  <StatusPill status={status} />
                  {type === "bug" && severity && (
                    <SeverityPill severity={severity} />
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Submitter card */}
          <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <h2 className="text-sm font-semibold text-foreground">Submitter</h2>
            <div className="mt-3 flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700 ring-1 ring-admin">
                {initialsOf(row.submitter?.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {row.submitter?.name ?? "Account deleted"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {row.submitter?.email ?? "—"}
                </p>
                {row.institution && (
                  <Link
                    href={`/admin/tenants/${row.institution.id}`}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:text-primary-800"
                  >
                    {row.institution.name}
                    <ExternalLink className="size-3" />
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Submission metadata */}
          <section className="grid gap-2 rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-2">
            <MetaRow icon={<Calendar className="size-3.5" />} label="Submitted">
              <span title={fmtFull(f.createdAt)}>
                {formatDistanceToNow(f.createdAt, { addSuffix: true })}
              </span>
            </MetaRow>
            <MetaRow
              icon={<Monitor className="size-3.5" />}
              label="Browser / OS"
            >
              {parseBrowser(f.userAgent)} · {parseOs(f.userAgent)}
            </MetaRow>
            {f.pageUrl && (
              <MetaRow
                icon={<Globe className="size-3.5" />}
                label="Page URL"
                className="sm:col-span-2"
              >
                <span
                  className="truncate font-mono text-[11px]"
                  title={f.pageUrl}
                >
                  {f.pageUrl}
                </span>
              </MetaRow>
            )}
          </section>

          {/* Description */}
          <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <h2 className="text-sm font-semibold text-foreground">Description</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground">
              {f.description}
            </p>
          </section>

          {/* Screenshots */}
          {f.screenshotUrls.length > 0 && (
            <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
              <h2 className="text-sm font-semibold text-foreground">
                Screenshots ({f.screenshotUrls.length})
              </h2>
              <div className="mt-3">
                <FeedbackScreenshots urls={f.screenshotUrls} />
              </div>
            </section>
          )}

          {/* Video */}
          {f.videoUrl && (
            <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
              <h2 className="text-sm font-semibold text-foreground">Video</h2>
              <div className="mt-2">
                <Button asChild variant="outline" size="sm">
                  <a href={f.videoUrl} target="_blank" rel="noreferrer">
                    Watch <ExternalLink className="size-3.5" />
                  </a>
                </Button>
                <p className="mt-1.5 truncate font-mono text-[11px] text-muted-foreground">
                  {f.videoUrl}
                </p>
              </div>
            </section>
          )}
        </div>

        {/* Right rail */}
        <aside className="space-y-4">
          <FeedbackDetailActions
            id={f.id}
            initialStatus={status}
            initialNotes={f.adminNotes ?? ""}
          />

          <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <h3 className="text-sm font-semibold text-foreground">Quick info</h3>
            <dl className="mt-3 grid gap-2 text-xs">
              <Info label="ID">
                <span className="font-mono text-[11px] text-foreground">
                  {f.id}
                </span>
              </Info>
              <Info label="Created">
                <span title={fmtFull(f.createdAt)}>
                  {formatDistanceToNow(f.createdAt, { addSuffix: true })}
                </span>
              </Info>
              <Info label="Updated">
                <span title={fmtFull(f.updatedAt)}>
                  {formatDistanceToNow(f.updatedAt, { addSuffix: true })}
                </span>
              </Info>
              {f.resolvedAt && (
                <Info label="Resolved">
                  <span title={fmtFull(f.resolvedAt)}>
                    {formatDistanceToNow(f.resolvedAt, { addSuffix: true })}
                  </span>
                </Info>
              )}
              {resolver && (
                <Info label="Resolved by">
                  <span className="text-foreground">{resolver.name}</span>
                </Info>
              )}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function MetaRow({
  icon,
  label,
  children,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-start gap-2 text-xs ${className ?? ""}`}>
      <span className="mt-0.5 text-tertiary-foreground">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 text-foreground">{children}</p>
      </div>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[90px_1fr] gap-2">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );
}
