// API key helpers for attendance devices. Generated keys are shown once
// to the user; only their SHA-256 hash is stored, so a leak of the
// devices table doesn't compromise the keys.
import { createHash, randomBytes } from "crypto";

const PREFIX = "knwt_dev_";

export function generateApiKey(): string {
  return PREFIX + randomBytes(24).toString("base64url");
}

export function hashApiKey(plain: string): string {
  return createHash("sha256").update(plain).digest("hex");
}
