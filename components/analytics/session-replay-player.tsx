"use client";

import { useEffect, useRef, useState } from "react";
import "rrweb-player/dist/style.css";

type ReplayEvent = Record<string, unknown>;

/**
 * Mounts rrweb-player into a container. Expects at least 2 events.
 * Sizes itself to the host width so it works on mobile and desktop.
 */
export function SessionReplayPlayer({
  events,
}: {
  events: ReplayEvent[];
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 450 });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const width = Math.max(280, Math.floor(el.clientWidth));
      const height = Math.max(220, Math.round(width * 0.56));
      setSize({ width, height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || events.length < 2) return;

    let player: {
      $destroy?: () => void;
      pause?: () => void;
    } | null = null;
    let cancelled = false;
    setReady(false);
    setFailed(false);

    void (async () => {
      try {
        const mod = await import("rrweb-player");
        if (cancelled || !hostRef.current) return;

        hostRef.current.innerHTML = "";
        const Player = mod.default;
        const instance = new Player({
          target: hostRef.current,
          props: {
            events: events as never,
            width: size.width,
            height: size.height,
            autoPlay: true,
            skipInactive: true,
            showController: true,
            speed: 1,
            speedOption: [1, 2, 4, 8],
          },
        });
        player = instance as unknown as {
          $destroy?: () => void;
          pause?: () => void;
        };
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      try {
        player?.pause?.();
        player?.$destroy?.();
      } catch {
        /* ignore */
      }
      if (host) host.innerHTML = "";
    };
  }, [events, size.width, size.height]);

  if (events.length < 2) {
    return (
      <div className="flex h-[280px] items-center justify-center border bg-background px-4 text-center text-[13px] text-muted-foreground">
        Replay is still collecting — check back in a few seconds.
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative w-full overflow-hidden border bg-black">
      {!ready && !failed ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 text-[13px] text-white/80">
          Loading player…
        </div>
      ) : null}
      {failed ? (
        <div className="flex h-[280px] items-center justify-center bg-background px-4 text-center text-[13px] text-destructive">
          Couldn’t load the video player. Try refreshing the page.
        </div>
      ) : (
        <div ref={hostRef} className="rrweb-player-host mx-auto w-full" />
      )}
    </div>
  );
}
