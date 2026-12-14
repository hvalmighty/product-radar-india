import { getCookie, setCookie, getRequestUrl, setResponseHeader } from "@tanstack/react-start/server";

/** A server-issued bearer capability; only its digest is stored with private records. */
export async function portfolioOwner(create = false): Promise<string | null> {
  setResponseHeader("Cache-Control", "private, no-store");
  let token = getCookie("mpower_portfolio_owner");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    if (!create) return null;
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
    const secure = getRequestUrl().protocol === "https:";
    setCookie("mpower_portfolio_owner", token, { httpOnly: true, secure, sameSite: secure ? "none" : "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
