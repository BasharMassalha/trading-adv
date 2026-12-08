"use client";

import { useMemo, useState } from "react";
import {
  Users,
  Eye,
  FileText,
  Bot,
  Briefcase,
  Shield,
  Activity,
  UserPlus,
  Play,
  Video,
  MousePointerClick,
  ClipboardList,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard, StatGrid } from "@/components/dashboard/stat-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { VisitsChart } from "@/components/analytics/visits-chart";
import { SessionRecordingPanel } from "@/components/analytics/session-recording-panel";
import {
  EmptyState,
  SectionLead,
  UserCell,
  durationLabel,
  formatWhen,
  friendlyAction,
  friendlyPath,
} from "@/components/analytics/analytics-helpers";

export type AnalyticsDashboardData = Awaited<
  ReturnType<
    typeof import("@/server/services/analytics.service").analyticsService.getAdminDashboard
  >
>;

type SessionRow = AnalyticsDashboardData["recentSessions"][number];

function SessionCard({
  session,
  onWatch,
}: {
  session: SessionRow;
  onWatch: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onWatch}
      className="group flex w-full flex-col border bg-background p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium">
            {session.user?.email ?? "Anonymous visitor"}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {formatWhen(session.lastSeenAt)} · lasted{" "}
            {durationLabel(session.startedAt, session.lastSeenAt)}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
          <Play className="h-3 w-3" />
          Watch
        </span>
      </div>
      <div className="mt-3 space-y-1 text-[12px] text-muted-foreground">
        <div>
          Started on{" "}
          <span className="font-medium text-foreground">
            {friendlyPath(session.landingPath)}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <span>
            {[session.device, session.browser].filter(Boolean).join(" · ") ||
              "Unknown device"}
          </span>
          <span>
            {session.pageViewCount} page
            {session.pageViewCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>
    </button>
  );
}

export function AnalyticsDashboard({ data }: { data: AnalyticsDashboardData }) {
  const { stats } = data;
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [tab, setTab] = useState("recordings");

  const featuredReplays = useMemo(
    () => data.replaySessions.slice(0, 6),
    [data.replaySessions],
  );

  const maxPathCount = Math.max(1, ...data.topPaths.map((p) => p.count));
  const weekViews = data.visitsByDay.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Admin only"
        title="Analytics"
        description="See how people use the product: watch their sessions, track visits, and review important actions."
      />

      <div className="grid gap-3 border bg-surface p-4 sm:grid-cols-3 md:p-5">
        <GuideCard
          icon={Video}
          title="1. Watch recordings"
          body="Play back what a visitor saw and clicked — like a video of their visit."
        />
        <GuideCard
          icon={MousePointerClick}
          title="2. Track traffic"
          body="Page views and sessions show where people go and how busy the site is."
        />
        <GuideCard
          icon={ClipboardList}
          title="3. Audit actions"
          body="Sign-ins, portfolio imports, and AI analysis runs are logged with who and when."
        />
      </div>

      <StatGrid>
        <StatCard
          label="Recordings today"
          value={String(stats.replaysToday)}
          hint="Ready to watch"
          icon={Video}
        />
        <StatCard
          label="Page views today"
          value={String(stats.pageViewsToday)}
          hint={`${stats.pageViewsWeek} in the last 7 days`}
          icon={Eye}
        />
        <StatCard
          label="Sessions today"
          value={String(stats.sessionsToday)}
          hint={`${stats.sessionsWeek} in the last 7 days`}
          icon={Activity}
        />
        <StatCard
          label="Registered users"
          value={String(stats.usersRegistered)}
          hint={`${stats.usersGuest} guests · ${stats.usersToday} joined today`}
          icon={Users}
        />
      </StatGrid>

      <section className="border bg-surface p-4 md:p-5">
        <SectionLead
          title="Latest recordings"
          aside={
            <Badge variant="outline" className="gap-1">
              <Video className="h-3 w-3" />
              {data.replaySessions.length} playable
            </Badge>
          }
        >
          Click a card to open the video player. New visits are recorded
          automatically — refresh this page after browsing the app.
        </SectionLead>

        {featuredReplays.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredReplays.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                onWatch={() => setOpenSessionId(s.id)}
              />
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              title="No recordings yet"
              description="Open the app in another tab (or as a guest), click around for a few seconds, then come back here and refresh. Recordings show up automatically."
            />
          </div>
        )}

        {data.replaySessions.length > 6 ? (
          <div className="mt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTab("recordings")}
            >
              View all {data.replaySessions.length} recordings
            </Button>
          </div>
        ) : null}
      </section>

      <section className="border bg-surface p-4 md:p-5">
        <SectionLead
          title="Traffic over the last 30 days"
          aside={
            <span className="font-mono text-[12px] text-muted-foreground">
              {weekViews} total page views
            </span>
          }
        >
          Daily page views across the site. Spikes usually mean more people
          exploring portfolios, advisor, or upload.
        </SectionLead>
        <div className="mt-3">
          <VisitsChart data={data.visitsByDay} />
        </div>
      </section>

      <section className="space-y-3">
        <SectionLead title="Explore the details">
          Dig into every recording, page view, session, account, and audited
          action.
        </SectionLead>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="recordings">Recordings</TabsTrigger>
            <TabsTrigger value="visits">Page views</TabsTrigger>
            <TabsTrigger value="sessions">Sessions</TabsTrigger>
            <TabsTrigger value="audit">Audit log</TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="paths">Popular pages</TabsTrigger>
          </TabsList>

          <TabsContent value="recordings" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              Every session that has a playable video replay.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Started on</TableHead>
                  <TableHead>Length</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.replaySessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-nowrap text-[12.5px] text-muted-foreground">
                      {formatWhen(s.lastSeenAt)}
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <UserCell user={s.user} />
                    </TableCell>
                    <TableCell className="max-w-[180px]">
                      <div className="truncate text-[12.5px]">
                        {friendlyPath(s.landingPath)}
                      </div>
                      <div className="truncate font-mono text-[11px] text-faint">
                        {s.landingPath}
                      </div>
                    </TableCell>
                    <TableCell className="text-[12.5px]">
                      {durationLabel(s.startedAt, s.lastSeenAt)}
                      <span className="text-faint">
                        {" "}
                        · {s.pageViewCount} pages
                      </span>
                    </TableCell>
                    <TableCell className="text-[12px] capitalize text-muted-foreground">
                      {[s.device, s.browser].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        onClick={() => setOpenSessionId(s.id)}
                        className="gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Watch
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {data.replaySessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="p-0">
                      <EmptyState
                        title="Nothing to watch yet"
                        description="Recordings appear after real visits. Browse the product, then refresh."
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          <TabsContent value="visits" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              Each row is one page load. Open the session to see the full visit.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Page</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentPageViews.map((pv) => (
                  <TableRow key={pv.id}>
                    <TableCell className="whitespace-nowrap text-[12.5px] text-muted-foreground">
                      {formatWhen(pv.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-[240px]">
                      <div className="truncate text-[12.5px]">
                        {friendlyPath(pv.path)}
                      </div>
                      <div className="truncate font-mono text-[11px] text-faint">
                        {pv.path}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <UserCell user={pv.user} />
                    </TableCell>
                    <TableCell className="text-[12px] capitalize text-muted-foreground">
                      {[pv.device, pv.browser].filter(Boolean).join(" · ") ||
                        "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setOpenSessionId(pv.sessionId)}
                      >
                        Open session
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {data.recentPageViews.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="p-0">
                      <EmptyState
                        title="No page views yet"
                        description="Traffic will show up here as people move through the site."
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          <TabsContent value="sessions" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              A session is one continuous visit. “Ready” means a video replay is
              available.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Last seen</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Started on</TableHead>
                  <TableHead>Replay</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentSessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-nowrap text-[12.5px] text-muted-foreground">
                      {formatWhen(s.lastSeenAt)}
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <UserCell user={s.user} />
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate text-[12.5px]">
                      {friendlyPath(s.landingPath)}
                    </TableCell>
                    <TableCell>
                      {s.hasReplay ? (
                        <Badge variant="success" className="gap-1">
                          <Play className="h-3 w-3" />
                          Ready
                        </Badge>
                      ) : (
                        <Badge variant="outline">Timeline only</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-[12px] capitalize text-muted-foreground">
                      {[s.device, s.browser].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={s.hasReplay ? "default" : "outline"}
                        size="sm"
                        onClick={() => setOpenSessionId(s.id)}
                      >
                        {s.hasReplay ? "Watch" : "View timeline"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {data.recentSessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="p-0">
                      <EmptyState
                        title="No sessions yet"
                        description="Sessions start when someone lands on the site."
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          <TabsContent value="audit" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              {stats.auditToday} important action
              {stats.auditToday === 1 ? "" : "s"} today — sign-ins, imports, and
              analysis runs.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>What happened</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentAudits.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap text-[12.5px] text-muted-foreground">
                      {formatWhen(a.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="text-[12.5px] font-medium">
                        {friendlyAction(a.action)}
                      </div>
                      <div className="font-mono text-[10px] text-faint">
                        {a.action}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate text-[12.5px]">
                      {a.email ?? a.user?.email ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-[320px] truncate text-[12.5px] text-muted-foreground">
                      {a.summary ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {data.recentAudits.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-0">
                      <EmptyState
                        title="No audited actions yet"
                        description="Sign-ins, portfolio imports, and AI analysis starts will appear here."
                      />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TabsContent>

          <TabsContent value="users" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              Newest accounts and how much they’ve used the product.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <MiniStat
                icon={UserPlus}
                label="Registered"
                value={stats.usersRegistered}
              />
              <MiniStat icon={Users} label="Guests" value={stats.usersGuest} />
              <MiniStat
                icon={Briefcase}
                label="Portfolios"
                value={stats.portfoliosTotal}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Joined</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Usage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="whitespace-nowrap text-[12.5px] text-muted-foreground">
                      {formatWhen(u.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate">
                      {u.email}
                    </TableCell>
                    <TableCell>{u.name ?? "—"}</TableCell>
                    <TableCell>
                      {u.isGuest ? (
                        <Badge variant="outline">guest trial</Badge>
                      ) : (
                        <Badge>registered</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-[12px] text-muted-foreground">
                      {u.portfolios} portfolios · {u.reports} reports ·{" "}
                      {u.agents} agents
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>

          <TabsContent value="paths" className="space-y-3">
            <p className="text-[12.5px] text-muted-foreground">
              Most-visited pages in the last 7 days.
            </p>
            <div className="space-y-2 border bg-surface p-4">
              {data.topPaths.length === 0 ? (
                <EmptyState
                  title="No path data yet"
                  description="Popular pages will rank here once traffic arrives."
                />
              ) : (
                data.topPaths.map((p) => (
                  <div key={p.path} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {friendlyPath(p.path)}
                        </div>
                        <div className="truncate font-mono text-[11px] text-faint">
                          {p.path}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-muted-foreground">
                        {p.count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-background">
                      <div
                        className="h-full bg-primary/70"
                        style={{
                          width: `${Math.max(4, (p.count / maxPathCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <MiniStat
                icon={FileText}
                label="AI reports"
                value={stats.reportsTotal}
              />
              <MiniStat
                icon={Bot}
                label="Trading agents"
                value={stats.agentsTotal}
              />
              <MiniStat
                icon={Briefcase}
                label="Portfolios"
                value={stats.portfoliosTotal}
              />
              <MiniStat
                icon={Shield}
                label="Audits today"
                value={stats.auditToday}
              />
            </div>
          </TabsContent>
        </Tabs>
      </section>

      {openSessionId ? (
        <SessionRecordingPanel
          sessionId={openSessionId}
          onClose={() => setOpenSessionId(null)}
        />
      ) : null}
    </div>
  );
}

function GuideCard({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border bg-background">
        <Icon className="h-4 w-4 text-faint" />
      </div>
      <div>
        <div className="text-[13px] font-medium">{title}</div>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
          {body}
        </p>
      </div>
    </div>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-3 border bg-surface px-4 py-3">
      <Icon className="h-4 w-4 text-faint" />
      <div>
        <div className="text-[11px] text-faint">{label}</div>
        <div className="font-mono text-[16px] font-semibold">{value}</div>
      </div>
    </div>
  );
}
