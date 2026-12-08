import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { isAdminSession } from "@/lib/admin";
import { analyticsService } from "@/server/services/analytics.service";
import { AnalyticsDashboard } from "@/components/analytics/analytics-dashboard";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!isAdminSession(session)) redirect("/dashboard");

  const data = await analyticsService.getAdminDashboard();
  return <AnalyticsDashboard data={data} />;
}
