"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const VISITOR_KEY = "tadv_vid";
const SESSION_KEY = "tadv_asid";

function randomId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}

function getStoredSessionId() {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function storeSessionId(id: string) {
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    /* ignore */
  }
}

type QueuedEvent = {
  type: "click" | "heartbeat" | "visibility" | "custom";
  path?: string;
  label?: string;
  meta?: Record<string, unknown>;
  at?: string;
};

/**
 * First-party visit + session timeline tracker.
 * Sends pageviews on route changes and light interaction events for admin replay.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queueRef = useRef<QueuedEvent[]>([]);
  const lastPathRef = useRef<string | null>(null);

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
    if (!pathname) return;
    // Skip noisy admin self-traffic on the analytics page itself? Keep it —
    // admins still generate useful coverage of the product.
    const search = searchParams?.toString()
      ? `?${searchParams.toString()}`
      : "";
    const fullPath = `${pathname}${search}`;
    if (lastPathRef.current === fullPath) return;
    lastPathRef.current = fullPath;

    const events = queueRef.current.splice(0, queueRef.current.length);
    const visitorId = getOrCreateVisitorId();
    const sessionId = getStoredSessionId() ?? undefined;

    const payload = {
      visitorId,
      sessionId,
      path: pathname,
      search: search || null,
      title: typeof document !== "undefined" ? document.title : null,
      referrer: typeof document !== "undefined" ? document.referrer || null : null,
      userAgent:
        typeof navigator !== "undefined" ? navigator.userAgent : null,
      events,
    };

    const body = JSON.stringify(payload);
    const send = () =>
      fetch("/api/analytics/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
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
          /* swallow — analytics must never break the app */
        });

    void send();
  }, [pathname, searchParams]);

  return null;
}
