import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export const auditRepository = {
  create(data: Prisma.AuditLogCreateInput) {
    return prisma.auditLog.create({ data });
  },

  listRecent(take = 100) {
    return prisma.auditLog.findMany({
      take,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, name: true, isGuest: true } },
      },
    });
  },

  countSince(since: Date) {
    return prisma.auditLog.count({ where: { createdAt: { gte: since } } });
  },
};
