import { headers } from "next/headers";
import { getSession } from "@/lib/auth";
import { ok, withErrorHandling } from "@/lib/api-response";
import { analyticsService } from "@/server/services/analytics.service";
import { analyticsCollectSchema } from "@/server/validators/analytics.validator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrorHandling(async (req: Request) => {
  const body = analyticsCollectSchema.parse(await req.json());
  const session = await getSession();
  const h = headers();
  const ua = body.userAgent ?? h.get("user-agent");

  const result = await analyticsService.collect(
    { ...body, userAgent: ua },
    { userId: session?.userId ?? null },
  );

  return ok(result);
});
