// Tiny user-agent parser — best-effort, only used for the admin
// feedback detail page so a triager can see roughly which browser the
// user was on. Not security-sensitive; we don't need the full ua-parser
// library for this single read-out.
export function parseBrowser(ua: string | null | undefined): string {
  if (!ua) return "Unknown";
  // Order matters: Edge / Opera ship a "Chrome" token too, so we sniff
  // them first.
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return "Opera";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Chrome\//i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) return "Safari";
  return ua.slice(0, 80);
}

export function parseOs(ua: string | null | undefined): string {
  if (!ua) return "Unknown";
  if (/Windows NT 10/i.test(ua)) return "Windows 10/11";
  if (/Windows NT/i.test(ua)) return "Windows";
  if (/Mac OS X/i.test(ua)) return "macOS";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iOS/i.test(ua)) return "iOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}
