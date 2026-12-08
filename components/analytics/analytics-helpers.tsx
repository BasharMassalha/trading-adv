import { Badge } from "@/components/ui/badge";

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatWhenFull(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function durationLabel(start: string, end: string) {
  const ms = Math.max(0, new Date(end).getTime() - new Date(start).getTime());
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  if (min < 60) return rem ? `${min}m ${rem}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m`;
}

export function friendlyPath(path: string | null | undefined) {
  if (!path || path === "/") return "Home";
  const labels: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/portfolio": "Portfolios",
    "/portfolio/upload": "Upload portfolio",
    "/advisor": "AI advisor",
    "/agent": "Trading agent",
    "/superinvestors": "Superinvestors",
    "/markets": "Markets",
    "/market-risk": "Market risk",
    "/settings": "Settings",
    "/onboarding": "Onboarding",
    "/sign-in": "Sign in",
    "/sign-up": "Sign up",
  };
  if (labels[path]) return labels[path];
  if (path.startsWith("/portfolio/")) return "Portfolio detail";
  if (path.startsWith("/superinvestors/")) return "Investor profile";
  return path;
}

const ACTION_LABELS: Record<string, string> = {
  "auth.sign_in": "Signed in",
  "auth.sign_up": "Created account",
  "auth.sign_out": "Signed out",
  "portfolio.import_create": "Imported portfolio",
  "portfolio.import_replace": "Updated portfolio",
  "portfolio.delete": "Deleted portfolio",
  "analysis.start": "Started AI analysis",
};

export function friendlyAction(action: string) {
  return ACTION_LABELS[action] ?? action.replace(/\./g, " · ");
}

export function UserCell({
  user,
  fallback = "Anonymous visitor",
}: {
  user: { email: string; isGuest?: boolean; name?: string | null } | null;
  fallback?: string;
}) {
  if (!user) return <span className="text-faint">{fallback}</span>;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 truncate">
      <span className="truncate">{user.email}</span>
      {user.isGuest ? (
        <Badge variant="outline" className="shrink-0 text-[10px]">
          guest
        </Badge>
      ) : null}
    </span>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="border border-dashed bg-background px-5 py-12 text-center">
      <p className="text-[13.5px] font-medium">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

export function SectionLead({
  title,
  children,
  aside,
}: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">
          {children}
        </p>
      </div>
      {aside}
    </div>
  );
}
