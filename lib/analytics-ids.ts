/** Shared visitor / analytics-session id helpers (client-safe). */

export const VISITOR_KEY = "tadv_vid";
export const SESSION_KEY = "tadv_asid";

export function randomAnalyticsId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomAnalyticsId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return randomAnalyticsId();
  }
}

export function getStoredSessionId() {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function storeSessionId(id: string) {
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    /* ignore */
  }
}
