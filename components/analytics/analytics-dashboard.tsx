"use client";

import { useState } from "react";
import {
  Users,
  Eye,
  FileText,
  Bot,
  Briefcase,
  Shield,
  Activity,
  UserPlus,
} from "lucide-react";
import { PageHeader, SectionTitle } from "@/components/layout/page-header";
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

export type AnalyticsDashboardData = Awaited<
  ReturnType<
    typeof import("@/server/services/analytics.service").analyticsService.getAdminDashboard
  >
>;

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function UserCell({
  user,
  fallback = "Anonymous",
}: {
  user: { email: string; isGuest?: boolean; name?: string | null } | null;
  fallback?: string;
}) {
  if (!user) return <span className="text-faint">{fallback}</span>;
  return (
    <span className="truncate">
      {user.email}
      {user.isGuest ? (
        <Badge variant="outline" className="ml-1.5 align-middle text-[10px]">
          guest
        </Badge>
      ) : null}
    </span>
  );
}

export function AnalyticsDashboard({ data }: { data: AnalyticsDashboardData }) {
  const { stats } = data;
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Analytics"
        description="Site activity, session timelines, and audit trail — visible only to the admin account."
      />

      <StatGrid>
        <StatCard
          label="Page views today"
          value={String(stats.pageViewsToday)}
          hint={`${stats.pageViewsWeek} this week`}
          icon={Eye}
        />
        <StatCard
          label="Sessions today"
          value={String(stats.sessionsToday)}
          hint={`${stats.sessionsWeek} this week`}
          icon={Activity}
        />
        <StatCard
          label="Users"
          value={String(stats.usersRegistered)}
          hint={`${stats.usersGuest} guests · ${stats.usersToday} new today`}
          icon={Users}
        />
        <StatCard
          label="Audit events today"
          value={String(stats.auditToday)}
          hint={`${stats.portfoliosTotal} portfolios · ${stats.reportsTotal} reports · ${stats.agentsTotal} agents`}
          icon={Shield}
        />
      </StatGrid>

      <div className="border bg-surface p-4 md:p-5">
        <SectionTitle>Visits · last 30 days</SectionTitle>
        <div className="mt-3">
          <VisitsChart data={data.visitsByDay} />
        </div>
      </div>

      <Tabs defaultValue="visits">
        <TabsList>
          <TabsTrigger value="visits">Visits</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="paths">Top paths</TabsTrigger>
        </TabsList>

        <TabsContent value="visits" className="space-y-3">
          <SectionTitle>Recent page views</SectionTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Path</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Device</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentPageViews.map((pv) => (
                <TableRow key={pv.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                    {formatWhen(pv.createdAt)}
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate font-mono text-[12px]">
                    {pv.path}
                  </TableCell>
                  <TableCell className="max-w-[200px]">
                    <UserCell user={pv.user} />
                  </TableCell>
                  <TableCell className="text-[12px] text-muted-foreground">
                    {[pv.device, pv.browser].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setOpenSessionId(pv.sessionId)}
                    >
                      Session
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {data.recentPageViews.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No page views recorded yet. Browse the app to start
                    collecting.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="sessions" className="space-y-3">
          <SectionTitle>Recent sessions</SectionTitle>
          <p className="text-[12.5px] text-muted-foreground">
            Each session is an activity timeline (pages, clicks, visibility) —
            not a video recording.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Last seen</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Landing</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead>Device</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentSessions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                    {formatWhen(s.lastSeenAt)}
                  </TableCell>
                  <TableCell className="max-w-[200px]">
                    <UserCell user={s.user} />
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate font-mono text-[12px]">
                    {s.landingPath ?? "—"}
                  </TableCell>
                  <TableCell className="text-[12px]">
                    {s.pageViewCount} views · {s.eventCount} events
                  </TableCell>
                  <TableCell className="text-[12px] text-muted-foreground">
                    {[s.device, s.browser].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setOpenSessionId(s.id)}
                    >
                      Open timeline
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {data.recentSessions.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No sessions yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="audit" className="space-y-3">
          <SectionTitle>Who did what</SectionTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Summary</TableHead>
                <TableHead>Resource</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentAudits.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                    {formatWhen(a.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {a.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-[12.5px]">
                    {a.email ?? a.user?.email ?? "—"}
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-[12.5px]">
                    {a.summary ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-faint">
                    {a.resource
                      ? `${a.resource}${a.resourceId ? `:${a.resourceId.slice(0, 8)}` : ""}`
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
              {data.recentAudits.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No audit events yet. Sign-ins and key actions will appear
                    here.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="users" className="space-y-3">
          <SectionTitle>Recent accounts</SectionTitle>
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
                  <TableCell className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">
                    {formatWhen(u.createdAt)}
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate">
                    {u.email}
                  </TableCell>
                  <TableCell>{u.name ?? "—"}</TableCell>
                  <TableCell>
                    {u.isGuest ? (
                      <Badge variant="outline">guest</Badge>
                    ) : (
                      <Badge>registered</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-[12px] text-muted-foreground">
                    {u.portfolios}p · {u.reports}r · {u.agents}a
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="paths" className="space-y-3">
          <SectionTitle>Top paths · last 7 days</SectionTitle>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Path</TableHead>
                <TableHead className="text-right">Views</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.topPaths.map((p) => (
                <TableRow key={p.path}>
                  <TableCell className="font-mono text-[12px]">{p.path}</TableCell>
                  <TableCell className="text-right font-mono">
                    {p.count}
                  </TableCell>
                </TableRow>
              ))}
              {data.topPaths.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={2}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No path data yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>

          <div className="grid gap-3 sm:grid-cols-3">
            <MiniStat
              icon={FileText}
              label="AI reports"
              value={stats.reportsTotal}
            />
            <MiniStat icon={Bot} label="Trading agents" value={stats.agentsTotal} />
            <MiniStat
              icon={Briefcase}
              label="Portfolios"
              value={stats.portfoliosTotal}
            />
          </div>
        </TabsContent>
      </Tabs>

      {openSessionId ? (
        <SessionRecordingPanel
          sessionId={openSessionId}
          onClose={() => setOpenSessionId(null)}
        />
      ) : null}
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
