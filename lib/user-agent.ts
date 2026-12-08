/**
 * Lightweight UA sniffing for analytics — good enough for admin dashboards,
 * not a full device-detection library.
 */

export function parseUserAgent(ua: string | null | undefined): {
  device: string;
  browser: string;
} {
  if (!ua) return { device: "unknown", browser: "unknown" };
  const lower = ua.toLowerCase();

  let device = "desktop";
  if (/ipad|tablet/.test(lower)) device = "tablet";
  else if (/mobi|iphone|android/.test(lower)) device = "mobile";

  let browser = "other";
  if (lower.includes("edg/")) browser = "edge";
  else if (lower.includes("chrome/") && !lower.includes("edg/"))
    browser = "chrome";
  else if (lower.includes("safari/") && !lower.includes("chrome/"))
    browser = "safari";
  else if (lower.includes("firefox/")) browser = "firefox";

  return { device, browser };
}
