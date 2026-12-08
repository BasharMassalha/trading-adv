import { requireAdmin } from "@/lib/admin";
import { ok, withErrorHandling } from "@/lib/api-response";
import { NotFoundError } from "@/lib/errors";
import { analyticsService } from "@/server/services/analytics.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrorHandling(
  async (
    _req: Request,
    ctx: { params: { id: string } },
  ) => {
    await requireAdmin();
    const detail = await analyticsService.getSessionRecording(ctx.params.id);
    if (!detail) throw new NotFoundError("Session not found.");
    return ok(detail);
  },
);
