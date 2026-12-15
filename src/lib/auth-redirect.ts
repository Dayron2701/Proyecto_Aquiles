/** Limit auth redirects to private Aquiles routes; reject protocol-relative and encoded escapes. */
export function safeAuthNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\u0000-\u0020\u007f]/.test(value)) return "/app";
  try {
    const url = new URL(value, "https://aquiles.invalid");
    if (url.origin !== "https://aquiles.invalid") return "/app";
    if (url.pathname !== "/app" && !url.pathname.startsWith("/app/")) return "/app";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/app";
  }
}
