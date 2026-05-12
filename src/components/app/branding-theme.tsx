// Server-rendered <style> tag that overrides the key brand CSS
// variables when the current tenant has custom colours. Mounted once
// near the top of the authenticated shell so the override applies to
// every descendant. Tints (primary-50/100/200) and shades
// (700/800/900) keep their defaults — when those need to feel
// "branded" later we can compute a full ramp from the chosen hex, but
// for now overriding just the action-facing tokens (primary, ring,
// action, accent) is enough for the colour to read across the UI.
function escapeCss(value: string): string {
  // Hex strings only — strict allowlist so we can interpolate safely.
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : "";
}

export function BrandingTheme({
  primary,
  accent,
}: {
  primary: string | null;
  accent: string | null;
}) {
  const safePrimary = primary ? escapeCss(primary) : "";
  const safeAccent = accent ? escapeCss(accent) : "";
  if (!safePrimary && !safeAccent) return null;

  const rules: string[] = [];
  if (safePrimary) {
    rules.push(`--primary:${safePrimary}`);
    rules.push(`--primary-500:${safePrimary}`);
    rules.push(`--primary-600:${safePrimary}`);
    rules.push(`--action:${safePrimary}`);
    rules.push(`--action-hover:${safePrimary}`);
    rules.push(`--ring:${safePrimary}`);
  }
  if (safeAccent) {
    rules.push(`--accent:${safeAccent}`);
  }
  const css = `:root{${rules.join(";")}}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
