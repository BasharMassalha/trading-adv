"use client";

import { useEffect, useState } from "react";
import { Loader2, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { SessionReplayPlayer } from "@/components/analytics/session-replay-player";
import {
  durationLabel,
  formatWhenFull,
  friendlyPath,
} from "@/components/analytics/analytics-helpers";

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
    hasReplay: boolean;
    replayEventCount: number;
    user: {
      id: string;
      email: string;
      name: string | null;
      isGuest: boolean;
    } | null;
  };
  timeline: TimelineItem[];
  replayEvents: Record<string, unknown>[];
};

function kindLabel(kind: string) {
  if (kind === "pageview") return "Opened page";
  if (kind === "click") return "Clicked";
  if (kind === "visibility") return "Tab visibility";
  if (kind === "heartbeat") return "Still active";
  return kind;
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const hasVideo =
    !!data?.session.hasReplay && (data.replayEvents?.length ?? 0) >= 2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[96vh] w-full max-w-5xl flex-col border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Session recording"
      >
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight">
                Session recording
              </h3>
              {hasVideo ? (
                <Badge variant="success" className="gap-1">
                  <Play className="h-3 w-3" />
                  Video ready
                </Badge>
              ) : loading ? null : (
                <Badge variant="outline">Timeline only</Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
              {data?.session.user?.email ??
                (loading ? "Loading…" : "Anonymous visitor")}
              {data
                ? ` · ${durationLabel(data.session.startedAt, data.session.lastSeenAt)}`
                : null}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading recording…
            </div>
          ) : null}

          {error ? (
            <div className="border border-destructive/30 bg-destructive-soft px-4 py-10 text-center text-[13px] text-destructive">
              {error}
            </div>
          ) : null}

          {data ? (
            <div className="space-y-4">
              <div className="grid gap-2 text-[12.5px] sm:grid-cols-3 lg:grid-cols-6">
                <Meta
                  label="Who"
                  value={
                    data.session.user
                      ? `${data.session.user.email}${data.session.user.isGuest ? " (guest)" : ""}`
                      : "Anonymous visitor"
                  }
                />
                <Meta
                  label="Device"
                  value={`${data.session.device ?? "—"} · ${data.session.browser ?? "—"}`}
                />
                <Meta
                  label="Started"
                  value={formatWhenFull(data.session.startedAt)}
                />
                <Meta
                  label="Duration"
                  value={durationLabel(
                    data.session.startedAt,
                    data.session.lastSeenAt,
                  )}
                />
                <Meta
                  label="Started on"
                  value={friendlyPath(data.session.landingPath)}
                />
                <Meta
                  label="Activity"
                  value={`${data.session.pageViewCount} pages · ${data.timeline.length} events`}
                />
              </div>

              <Tabs defaultValue={hasVideo ? "replay" : "timeline"}>
                <TabsList>
                  <TabsTrigger value="replay">Watch video</TabsTrigger>
                  <TabsTrigger value="timeline">Step-by-step</TabsTrigger>
                </TabsList>

                <TabsContent value="replay" className="space-y-2">
                  {hasVideo ? (
                    <>
                      <p className="text-[12px] leading-relaxed text-muted-foreground">
                        This plays back the visit like a video (mouse, scrolls,
                        page changes). Typed input is masked for privacy.
                      </p>
                      <SessionReplayPlayer events={data.replayEvents} />
                    </>
                  ) : (
                    <div className="border bg-background px-4 py-10 text-center">
                      <p className="text-[13.5px] font-medium">
                        No video for this session
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
                        Older sessions may only have a timeline. New visits
                        record video automatically — pick one marked Ready from
                        the recordings list.
                      </p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="timeline" className="space-y-2">
                  <p className="text-[12px] text-muted-foreground">
                    Chronological list of pages opened and clicks — useful when
                    you want the story without watching the video.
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
                            {formatWhenFull(item.at)}
                          </span>
                          <span className="rounded-sm bg-background px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            {kindLabel(item.kind)}
                          </span>
                        </div>
                        <div className="mt-1 text-[13px]">
                          {item.kind === "pageview"
                            ? friendlyPath(item.path)
                            : item.label || item.path || "—"}
                        </div>
                        {item.path ? (
                          <div className="mt-0.5 font-mono text-[11px] text-faint">
                            {item.path}
                          </div>
                        ) : null}
                      </li>
                    ))}
                    {data.timeline.length === 0 ? (
                      <li className="text-[13px] text-muted-foreground">
                        No step-by-step events for this session yet.
                      </li>
                    ) : null}
                  </ol>
                </TabsContent>
              </Tabs>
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
      <div className="mt-0.5 truncate text-[12.5px]" title={value}>
        {value}
      </div>
    </div>
  );
}
