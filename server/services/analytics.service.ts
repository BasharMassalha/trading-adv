import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseUserAgent } from "@/lib/user-agent";
import { analyticsRepository } from "@/server/repositories/analytics.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import type {
  AnalyticsCollectInput,
  AnalyticsReplayInput,
} from "@/server/validators/analytics.validator";

/** Soft cap so a single long session cannot explode DB storage. */
const MAX_REPLAY_CHUNKS_PER_SESSION = 400;

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function daysAgo(n: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

export const analyticsService = {
  async collect(
    input: AnalyticsCollectInput,
    opts: { userId?: string | null },
  ) {
    const ua = input.userAgent ?? null;
    const { device, browser } = parseUserAgent(ua);

    let session =
      (input.sessionId
        ? await analyticsRepository.findSessionById(input.sessionId)
        : null) ??
      (await analyticsRepository.findOpenSessionForVisitor(input.visitorId));

    if (!session) {
      session = await analyticsRepository.createSession({
        visitorId: input.visitorId,
        landingPath: input.path,
        referrer: input.referrer ?? undefined,
        userAgent: ua ?? undefined,
        device,
        browser,
        ...(opts.userId
          ? { user: { connect: { id: opts.userId } } }
          : {}),
      });
    } else {
      session = await analyticsRepository.updateSession(session.id, {
        lastSeenAt: new Date(),
        ...(opts.userId && !session.userId
          ? { user: { connect: { id: opts.userId } } }
          : {}),
        ...(!session.userAgent && ua
          ? { userAgent: ua, device, browser }
          : {}),
      });
    }

    await analyticsRepository.createPageView({
      path: input.path,
      title: input.title ?? undefined,
      referrer: input.referrer ?? undefined,
      search: input.search ?? undefined,
      userAgent: ua ?? undefined,
      session: { connect: { id: session.id } },
      ...(opts.userId
        ? { user: { connect: { id: opts.userId } } }
        : {}),
    });

    const eventRows: Array<{
      sessionId: string;
      userId: string | null;
      type: string;
      path: string | null;
      label: string | null;
      meta?: Prisma.InputJsonValue;
      createdAt: Date;
    }> =
      input.events?.map((e) => ({
        sessionId: session!.id,
        userId: opts.userId ?? null,
        type: e.type,
        path: e.path ?? input.path,
        label: e.label ?? null,
        meta: e.meta
          ? (e.meta as Prisma.InputJsonValue)
          : undefined,
        createdAt: e.at ? new Date(e.at) : new Date(),
      })) ?? [];

    // Always record a pageview event for the session timeline.
    eventRows.unshift({
      sessionId: session.id,
      userId: opts.userId ?? null,
      type: "pageview",
      path: input.path,
      label: input.title ?? input.path,
      createdAt: new Date(),
    });

    await analyticsRepository.createEvents(eventRows);

    await analyticsRepository.updateSession(session.id, {
      pageViewCount: { increment: 1 },
      eventCount: { increment: eventRows.length },
      lastSeenAt: new Date(),
    });

    return { sessionId: session.id };
  },

  async ingestReplay(
    input: AnalyticsReplayInput,
    opts: { userId?: string | null },
  ) {
    let session = await analyticsRepository.findSessionById(input.sessionId);

    if (!session || session.visitorId !== input.visitorId) {
      session =
        (await analyticsRepository.findOpenSessionForVisitor(input.visitorId)) ??
        null;
    }

    if (!session) {
      session = await analyticsRepository.createSession({
        visitorId: input.visitorId,
        device: "unknown",
        browser: "unknown",
        ...(opts.userId
          ? { user: { connect: { id: opts.userId } } }
          : {}),
      });
    }

    const existingChunks = await analyticsRepository.countReplayChunks(
      session.id,
    );
    if (existingChunks >= MAX_REPLAY_CHUNKS_PER_SESSION) {
      return { sessionId: session.id, accepted: false as const, reason: "cap" };
    }

    try {
      await analyticsRepository.createReplayChunk({
        sessionId: session.id,
        seq: input.seq,
        events: input.events as Prisma.InputJsonValue,
        eventCount: input.events.length,
      });
    } catch (err) {
      // Duplicate seq from retries — treat as success.
      const message = err instanceof Error ? err.message : String(err);
      if (!/unique|Unique|P2002/.test(message)) throw err;
      return { sessionId: session.id, accepted: true as const, duplicate: true };
    }

    await analyticsRepository.updateSession(session.id, {
      hasReplay: true,
      replayEventCount: { increment: input.events.length },
      lastSeenAt: new Date(),
      ...(opts.userId && !session.userId
        ? { user: { connect: { id: opts.userId } } }
        : {}),
    });

    return { sessionId: session.id, accepted: true as const };
  },

  async getAdminDashboard() {
    const today = startOfDay();
    const week = daysAgo(7);
    const month = daysAgo(30);

    const [
      usersTotal,
      usersRegistered,
      usersGuest,
      usersToday,
      portfoliosTotal,
      reportsTotal,
      agentsTotal,
      pageViewsToday,
      pageViewsWeek,
      sessionsToday,
      sessionsWeek,
      replaysToday,
      auditToday,
      recentPageViews,
      recentSessions,
      replaySessions,
      recentAudits,
      visitsByDayRaw,
      topPathsRaw,
      recentUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isGuest: false } }),
      prisma.user.count({ where: { isGuest: true } }),
      prisma.user.count({ where: { createdAt: { gte: today } } }),
      prisma.portfolio.count(),
      prisma.aIReport.count(),
      prisma.tradingAgent.count(),
      analyticsRepository.countPageViewsSince(today),
      analyticsRepository.countPageViewsSince(week),
      analyticsRepository.countSessionsSince(today),
      analyticsRepository.countSessionsSince(week),
      analyticsRepository.countReplaySessionsSince(today),
      auditRepository.countSince(today),
      analyticsRepository.listRecentPageViews(80),
      analyticsRepository.listRecentSessions(40),
      analyticsRepository.listReplaySessions(40),
      auditRepository.listRecent(80),
      analyticsRepository.pageViewsByDay(month),
      analyticsRepository.topPaths(week, 12),
      prisma.user.findMany({
        take: 40,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          name: true,
          isGuest: true,
          createdAt: true,
          _count: {
            select: {
              portfolios: true,
              aiReports: true,
              tradingAgents: true,
            },
          },
        },
      }),
    ]);

    const visitsByDay = visitsByDayRaw.map((r) => ({
      date: r.day.toISOString().slice(0, 10),
      count: Number(r.count),
    }));

    // Fill missing days in the last 30 so the chart is continuous.
    const filled: { date: string; count: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = daysAgo(i).toISOString().slice(0, 10);
      const hit = visitsByDay.find((v) => v.date === d);
      filled.push({ date: d, count: hit?.count ?? 0 });
    }

    const mapSession = (s: (typeof recentSessions)[number]) => ({
      id: s.id,
      visitorId: s.visitorId,
      startedAt: s.startedAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      landingPath: s.landingPath,
      pageViewCount: s.pageViewCount,
      eventCount: s.eventCount,
      hasReplay: s.hasReplay,
      replayEventCount: s.replayEventCount,
      device: s.device,
      browser: s.browser,
      userAgent: s.userAgent,
      user: s.user,
    });

    return {
      stats: {
        usersTotal,
        usersRegistered,
        usersGuest,
        usersToday,
        portfoliosTotal,
        reportsTotal,
        agentsTotal,
        pageViewsToday,
        pageViewsWeek,
        sessionsToday,
        sessionsWeek,
        replaysToday,
        auditToday,
      },
      visitsByDay: filled,
      topPaths: topPathsRaw.map((r) => ({
        path: r.path,
        count: Number(r.count),
      })),
      recentPageViews: recentPageViews.map((pv) => ({
        id: pv.id,
        path: pv.path,
        title: pv.title,
        referrer: pv.referrer,
        createdAt: pv.createdAt.toISOString(),
        user: pv.user,
        sessionId: pv.sessionId,
        device: pv.session.device,
        browser: pv.session.browser,
      })),
      recentSessions: recentSessions.map(mapSession),
      replaySessions: replaySessions.map(mapSession),
      recentAudits: recentAudits.map((a) => ({
        id: a.id,
        action: a.action,
        email: a.email,
        resource: a.resource,
        resourceId: a.resourceId,
        summary: a.summary,
        ip: a.ip,
        createdAt: a.createdAt.toISOString(),
        user: a.user,
        meta: a.meta,
      })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        isGuest: u.isGuest,
        createdAt: u.createdAt.toISOString(),
        portfolios: u._count.portfolios,
        reports: u._count.aiReports,
        agents: u._count.tradingAgents,
      })),
    };
  },

  async getSessionRecording(sessionId: string) {
    const detail = await analyticsRepository.getSessionDetail(sessionId);
    if (!detail) return null;

    const chunks = detail.hasReplay
      ? await analyticsRepository.listReplayChunks(sessionId)
      : [];

    const replayEvents = chunks.flatMap((chunk) => {
      const events = chunk.events;
      return Array.isArray(events) ? events : [];
    });

    const timeline = [
      ...detail.pageViews.map((pv) => ({
        id: `pv-${pv.id}`,
        kind: "pageview" as const,
        at: pv.createdAt.toISOString(),
        path: pv.path,
        label: pv.title ?? pv.path,
        meta: null as Record<string, unknown> | null,
      })),
      ...detail.events
        .filter((e) => e.type !== "pageview")
        .map((e) => ({
          id: `ev-${e.id}`,
          kind: e.type,
          at: e.createdAt.toISOString(),
          path: e.path,
          label: e.label,
          meta: (e.meta as Record<string, unknown> | null) ?? null,
        })),
    ].sort((a, b) => a.at.localeCompare(b.at));

    return {
      session: {
        id: detail.id,
        visitorId: detail.visitorId,
        startedAt: detail.startedAt.toISOString(),
        lastSeenAt: detail.lastSeenAt.toISOString(),
        landingPath: detail.landingPath,
        referrer: detail.referrer,
        userAgent: detail.userAgent,
        device: detail.device,
        browser: detail.browser,
        pageViewCount: detail.pageViewCount,
        eventCount: detail.eventCount,
        hasReplay: detail.hasReplay,
        replayEventCount: detail.replayEventCount,
        user: detail.user,
      },
      timeline,
      replayEvents,
    };
  },
};
