import { getSession } from "@/lib/auth";
import { ok, withErrorHandling } from "@/lib/api-response";
import { analyticsService } from "@/server/services/analytics.service";
import { analyticsReplaySchema } from "@/server/validators/analytics.validator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrorHandling(async (req: Request) => {
  const body = analyticsReplaySchema.parse(await req.json());
  const session = await getSession();
  const result = await analyticsService.ingestReplay(body, {
    userId: session?.userId ?? null,
  });
  return ok(result);
});
