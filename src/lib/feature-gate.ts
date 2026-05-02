// Feature gating: server-side requireFeature() guard for tRPC procedures.
// The companion useFeature() React hook lives in src/hooks/use-feature.ts.
//
// We throw a TRPCError with code FORBIDDEN so the HTTP layer returns 403
// directly, and stash a FeatureRequiredError on `cause`. The tRPC error
// formatter (see src/server/trpc.ts) reads the cause and surfaces a
// structured `{ kind: "feature-required", featureCode, requiredPlan }`
// payload that the client can pattern-match without parsing strings.
import { TRPCError } from "@trpc/server";
import type { db as DB } from "@/db";
import { getInstitutionFeatures } from "./subscription";

export class FeatureRequiredError extends Error {
  constructor(
    public featureCode: string,
    public requiredPlan?: string,
  ) {
    super(`Feature "${featureCode}" not available on current plan`);
    this.name = "FeatureRequiredError";
  }
}

export async function requireFeature(
  database: typeof DB,
  institutionId: string,
  featureCode: string,
): Promise<void> {
  const set = await getInstitutionFeatures(database, institutionId);
  if (!set.has(featureCode)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `Feature "${featureCode}" not available on current plan`,
      cause: new FeatureRequiredError(featureCode),
    });
  }
}

export async function hasFeature(
  database: typeof DB,
  institutionId: string,
  featureCode: string,
): Promise<boolean> {
  const set = await getInstitutionFeatures(database, institutionId);
  return set.has(featureCode);
}
