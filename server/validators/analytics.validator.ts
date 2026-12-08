import { z } from "zod";

export const analyticsCollectSchema = z.object({
  visitorId: z.string().min(8).max(64),
  sessionId: z.string().min(8).max(64).optional(),
  path: z.string().min(1).max(512),
  title: z.string().max(256).optional().nullable(),
  referrer: z.string().max(1024).optional().nullable(),
  search: z.string().max(512).optional().nullable(),
  userAgent: z.string().max(512).optional().nullable(),
  events: z
    .array(
      z.object({
        type: z.enum([
          "pageview",
          "click",
          "heartbeat",
          "visibility",
          "custom",
        ]),
        path: z.string().max(512).optional().nullable(),
        label: z.string().max(256).optional().nullable(),
        meta: z.record(z.unknown()).optional().nullable(),
        at: z.string().datetime().optional(),
      }),
    )
    .max(40)
    .optional()
    .default([]),
});

export type AnalyticsCollectInput = z.infer<typeof analyticsCollectSchema>;
