import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export const analyticsRepository = {
  findSessionById(id: string) {
    return prisma.analyticsSession.findUnique({ where: { id } });
  },

  findOpenSessionForVisitor(visitorId: string) {
    const cutoff = new Date(Date.now() - 30 * 60 * 1000);
    return prisma.analyticsSession.findFirst({
      where: {
        visitorId,
        endedAt: null,
        lastSeenAt: { gte: cutoff },
      },
      orderBy: { lastSeenAt: "desc" },
    });
  },

  createSession(data: Prisma.AnalyticsSessionCreateInput) {
    return prisma.analyticsSession.create({ data });
  },

  updateSession(id: string, data: Prisma.AnalyticsSessionUpdateInput) {
    return prisma.analyticsSession.update({ where: { id }, data });
  },

  createPageView(data: Prisma.PageViewCreateInput) {
    return prisma.pageView.create({ data });
  },

  createEvents(data: Prisma.AnalyticsEventCreateManyInput[]) {
    if (data.length === 0) return Promise.resolve({ count: 0 });
    return prisma.analyticsEvent.createMany({ data });
  },

  countPageViewsSince(since: Date) {
    return prisma.pageView.count({ where: { createdAt: { gte: since } } });
  },

  countSessionsSince(since: Date) {
    return prisma.analyticsSession.count({
      where: { startedAt: { gte: since } },
    });
  },

  listRecentPageViews(take = 100) {
    return prisma.pageView.findMany({
      take,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, name: true, isGuest: true } },
        session: { select: { id: true, visitorId: true, device: true, browser: true } },
      },
    });
  },

  listRecentSessions(take = 50) {
    return prisma.analyticsSession.findMany({
      take,
      orderBy: { lastSeenAt: "desc" },
      include: {
        user: { select: { id: true, email: true, name: true, isGuest: true } },
      },
    });
  },

  getSessionDetail(id: string) {
    return prisma.analyticsSession.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, name: true, isGuest: true } },
        pageViews: { orderBy: { createdAt: "asc" }, take: 200 },
        events: { orderBy: { createdAt: "asc" }, take: 500 },
      },
    });
  },

  pageViewsByDay(since: Date) {
    return prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "PageView"
      WHERE "createdAt" >= ${since}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
  },

  topPaths(since: Date, take = 15) {
    return prisma.$queryRaw<Array<{ path: string; count: bigint }>>`
      SELECT "path", COUNT(*)::bigint AS count
      FROM "PageView"
      WHERE "createdAt" >= ${since}
      GROUP BY "path"
      ORDER BY count DESC
      LIMIT ${take}
    `;
  },
};
