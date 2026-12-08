import type { Prisma } from "@prisma/client";
import { auditRepository } from "@/server/repositories/audit.repository";

export type AuditInput = {
  userId?: string | null;
  email?: string | null;
  action: string;
  resource?: string | null;
  resourceId?: string | null;
  summary?: string | null;
  meta?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
};

/**
 * Fire-and-forget audit writer — never throws to callers.
 */
export const auditService = {
  async log(input: AuditInput): Promise<void> {
    try {
      await auditRepository.create({
        action: input.action,
        email: input.email ?? undefined,
        resource: input.resource ?? undefined,
        resourceId: input.resourceId ?? undefined,
        summary: input.summary ?? undefined,
        meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: input.ip ?? undefined,
        userAgent: input.userAgent ?? undefined,
        ...(input.userId
          ? { user: { connect: { id: input.userId } } }
          : {}),
      });
    } catch (err) {
      console.error("[audit] failed to write log:", err);
    }
  },
};
