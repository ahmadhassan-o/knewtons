// Formatting helpers shared across the app. The lakh-comma grouping
// (1,28,500 not 128,500) is the way Pakistani prints render every figure
// — receipts, vouchers, fee structures. Don't switch to en-US grouping
// even if Node's Intl supports it; users will read it as wrong.

const LAKH_GROUP = /\B(?=(\d{2})+(?!\d))/g;

function groupLakh(intPart: string): string {
  if (intPart.length <= 3) return intPart;
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  return `${rest.replace(LAKH_GROUP, ",")},${last3}`;
}

export type FormatPKROptions = {
  // Show "Rs " prefix (default true). The voucher template renders it
  // separately and prefers the bare amount.
  withPrefix?: boolean;
  // Show fractional rupees (paisa). Default false — Pakistani fee
  // amounts are integer rupees in the wild.
  withDecimals?: boolean;
  // Display when amount is null / NaN. Default "—".
  fallback?: string;
};

export function formatPKR(
  amount: number | string | null | undefined,
  opts: FormatPKROptions = {},
): string {
  const { withPrefix = true, withDecimals = false, fallback = "—" } = opts;
  if (amount === null || amount === undefined || amount === "") return fallback;
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) return fallback;

  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const fixed = withDecimals ? abs.toFixed(2) : Math.round(abs).toString();
  const [intPart, dec] = fixed.split(".");
  const grouped = groupLakh(intPart);
  const body = dec ? `${grouped}.${dec}` : grouped;
  return `${withPrefix ? "Rs " : ""}${sign}${body}`;
}
