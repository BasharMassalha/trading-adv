"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TimelineItem = {
  id: string;
  kind: string;
  at: string;
  path: string | null;
  label: string | null;
  meta: Record<string, unknown> | null;
};

type SessionDetail = {
  session: {
    id: string;
    visitorId: string;
    startedAt: string;
    lastSeenAt: string;
    landingPath: string | null;
    referrer: string | null;
    userAgent: string | null;
    device: string | null;
    browser: string | null;
    pageViewCount: number;
    eventCount: number;
    user: {
      id: string;
      email: string;
      name: string | null;
      isGuest: boolean;
    } | null;
  };
  timeline: TimelineItem[];
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function SessionRecordingPanel({
  sessionId,
  onClose,
}: {
  sessionId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<SessionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);

    fetch(`/api/admin/analytics/sessions/${sessionId}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to load session");
        }
        if (!cancelled) setData(json.data as SessionDetail);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col border bg-surface shadow-lg">
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold tracking-tight">
              Session timeline
            </h3>
            <p className="mt-0.5 truncate font-mono text-[11px] text-faint">
              {sessionId}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading recording…
            </div>
          ) : null}

          {error ? (
            <p className="py-10 text-center text-[13px] text-destructive">
              {error}
            </p>
          ) : null}

          {data ? (
            <div className="space-y-4">
              <div className="grid gap-2 text-[12.5px] sm:grid-cols-2">
                <Meta
                  label="User"
                  value={
                    data.session.user
                      ? `${data.session.user.email}${data.session.user.isGuest ? " (guest)" : ""}`
                      : "Anonymous"
                  }
                />
                <Meta
                  label="Device"
                  value={`${data.session.device ?? "—"} · ${data.session.browser ?? "—"}`}
                />
                <Meta label="Started" value={formatTime(data.session.startedAt)} />
                <Meta label="Last seen" value={formatTime(data.session.lastSeenAt)} />
                <Meta
                  label="Landing"
                  value={data.session.landingPath ?? "—"}
                />
                <Meta
                  label="Activity"
                  value={`${data.session.pageViewCount} views · ${data.session.eventCount} events`}
                />
              </div>

              <p className="text-[11.5px] leading-relaxed text-faint">
                Event timeline (page views, clicks, visibility). Full video
                replay is not stored — this is a privacy-friendly activity
                recording.
              </p>

              <ol className="relative space-y-0 border-l border-border pl-4">
                {data.timeline.map((item) => (
                  <li key={item.id} className="relative pb-4 last:pb-0">
                    <span
                      className={cn(
                        "absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface",
                        item.kind === "pageview"
                          ? "bg-primary"
                          : item.kind === "click"
                            ? "bg-foreground"
                            : "bg-muted-foreground",
                      )}
                    />
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-mono text-[11px] text-faint">
                        {formatTime(item.at)}
                      </span>
                      <span className="rounded-sm bg-background px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                        {item.kind}
                      </span>
                    </div>
                    <div className="mt-1 text-[13px]">
                      {item.label || item.path || "—"}
                    </div>
                    {item.path && item.label !== item.path ? (
                      <div className="mt-0.5 font-mono text-[11px] text-faint">
                        {item.path}
                      </div>
                    ) : null}
                  </li>
                ))}
                {data.timeline.length === 0 ? (
                  <li className="text-[13px] text-muted-foreground">
                    No events recorded for this session yet.
                  </li>
                ) : null}
              </ol>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="border bg-background px-3 py-2">
      <div className="text-[11px] text-faint">{label}</div>
      <div className="mt-0.5 truncate text-[12.5px]">{value}</div>
    </div>
  );
}
