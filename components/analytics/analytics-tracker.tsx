"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  getOrCreateVisitorId,
  getStoredSessionId,
  storeSessionId,
} from "@/lib/analytics-ids";

type QueuedEvent = {
  type: "click" | "heartbeat" | "visibility" | "custom";
  path?: string;
  label?: string;
  meta?: Record<string, unknown>;
  at?: string;
};

type RrwebEvent = Record<string, unknown>;

/**
 * First-party visit tracking + rrweb DOM session recording.
 * Replay plays back like a video in the admin analytics UI.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queueRef = useRef<QueuedEvent[]>([]);
  const lastPathRef = useRef<string | null>(null);
  const replayBufferRef = useRef<RrwebEvent[]>([]);
  const replaySeqRef = useRef(0);
  const flushingRef = useRef(false);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const el =
        target.closest("a,button,[role='button'],[data-analytics]") ?? target;
      const tag = el.tagName?.toLowerCase?.() ?? "node";
      const label =
        el.getAttribute("data-analytics") ||
        el.getAttribute("aria-label") ||
        (el as HTMLAnchorElement).getAttribute?.("href") ||
        el.textContent?.trim()?.slice(0, 80) ||
        tag;
      queueRef.current.push({
        type: "click",
        path: window.location.pathname,
        label: `${tag}:${label}`,
        at: new Date().toISOString(),
      });
      if (queueRef.current.length > 30) {
        queueRef.current = queueRef.current.slice(-30);
      }
    };

    const onVisibility = () => {
      queueRef.current.push({
        type: "visibility",
        path: window.location.pathname,
        label: document.visibilityState,
        at: new Date().toISOString(),
      });
    };

    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      queueRef.current.push({
        type: "heartbeat",
        path: window.location.pathname,
        at: new Date().toISOString(),
      });
    }, 60_000);

    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(heartbeat);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stopRecord: (() => void) | undefined;
    let flushTimer: number | undefined;

    const flushReplay = async () => {
      if (flushingRef.current) return;
      const sessionId = getStoredSessionId();
      if (!sessionId) return;
      if (replayBufferRef.current.length === 0) return;

      const batch = replayBufferRef.current.splice(0, 100);
      if (batch.length === 0) return;

      flushingRef.current = true;
      const seq = replaySeqRef.current++;
      try {
        const res = await fetch("/api/analytics/replay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visitorId: getOrCreateVisitorId(),
            sessionId,
            seq,
            events: batch,
          }),
          keepalive: true,
        });
        if (!res.ok) {
          replayBufferRef.current = [...batch, ...replayBufferRef.current].slice(
            0,
            400,
          );
          replaySeqRef.current = Math.max(0, seq);
        }
      } catch {
        replayBufferRef.current = [...batch, ...replayBufferRef.current].slice(
          0,
          400,
        );
        replaySeqRef.current = Math.max(0, seq);
      } finally {
        flushingRef.current = false;
      }
    };

    void (async () => {
      try {
        const rrweb = await import("rrweb");
        if (cancelled) return;

        stopRecord =
          rrweb.record({
            emit(event) {
              replayBufferRef.current.push(event as unknown as RrwebEvent);
              if (replayBufferRef.current.length >= 80) {
                void flushReplay();
              }
            },
            maskAllInputs: true,
            maskInputOptions: {
              password: true,
              email: true,
              text: true,
              textarea: true,
              number: true,
              search: true,
            },
            blockClass: "rr-block",
            ignoreClass: "rr-ignore",
            slimDOMOptions: true,
            recordCanvas: false,
            sampling: {
              mousemove: 150,
              scroll: 200,
              input: "last",
            },
          }) ?? undefined;

        flushTimer = window.setInterval(() => {
          void flushReplay();
        }, 4000);

        const flushOnHide = () => {
          if (document.visibilityState === "hidden") void flushReplay();
        };
        document.addEventListener("visibilitychange", flushOnHide);
        window.addEventListener("pagehide", flushReplay);

        // Stash for cleanup
        (flushReplay as { _hide?: () => void })._hide = flushOnHide;
      } catch {
        /* recording is best-effort */
      }
    })();

    return () => {
      cancelled = true;
      if (flushTimer) window.clearInterval(flushTimer);
      stopRecord?.();
      const hide = (flushReplay as { _hide?: () => void })._hide;
      if (hide) document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flushReplay);
      void flushReplay();
    };
  }, []);

  useEffect(() => {
    if (!pathname) return;
    if (pathname.startsWith("/analytics")) return;

    const search = searchParams?.toString()
      ? `?${searchParams.toString()}`
      : "";
    const fullPath = `${pathname}${search}`;
    if (lastPathRef.current === fullPath) return;
    lastPathRef.current = fullPath;

    const events = queueRef.current.splice(0, queueRef.current.length);
    const visitorId = getOrCreateVisitorId();
    const sessionId = getStoredSessionId() ?? undefined;

    void fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorId,
        sessionId,
        path: pathname,
        search: search || null,
        title: typeof document !== "undefined" ? document.title : null,
        referrer:
          typeof document !== "undefined" ? document.referrer || null : null,
        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : null,
        events,
      }),
      keepalive: true,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          data?: { sessionId?: string };
        };
        if (json?.data?.sessionId) storeSessionId(json.data.sessionId);
      })
      .catch(() => {
        /* swallow */
      });
  }, [pathname, searchParams]);

  return null;
}
