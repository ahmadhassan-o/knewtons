// Shared Zod schemas for the onboarding wizard. The tRPC router uses these
// as procedure inputs; the wizard forms (react-hook-form + zod resolver) use
// them as client-side validators. One source of truth — if the API rejects
// a value, the form already showed the error.
import { z } from "zod";

export const ONBOARDING_STEPS = [
  "welcome",
  "institution",
  "head_office",
  "more_branches",
  "academic_year",
  "team",
  "done",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const INSTITUTION_TYPES = ["school", "college", "school_and_college"] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const EXAM_MODELS = [
  "annual",
  "term_with_final",
  "term_weighted",
  "semester",
  "continuous",
] as const;
export type ExamModel = (typeof EXAM_MODELS)[number];

export const TEAM_INVITE_ROLES = [
  "branch_admin",
  "accountant",
  "receptionist",
  "academic_coordinator",
] as const;
export type TeamInviteRole = (typeof TEAM_INVITE_ROLES)[number];

export const slugSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    "Lowercase letters, digits, hyphens. No leading or trailing hyphen.",
  );

export const saveInstitutionSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters").max(80),
  slug: slugSchema,
  institutionType: z.enum(INSTITUTION_TYPES),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  contactEmail: z.string().email().optional().or(z.literal("")),
  contactPhone: z.string().trim().max(40).optional().or(z.literal("")),
});
export type SaveInstitutionInput = z.infer<typeof saveInstitutionSchema>;

export const saveHeadOfficeSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: z.string().trim().min(2).max(500),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  inChargeName: z.string().trim().max(80).optional().or(z.literal("")),
});
export type SaveHeadOfficeInput = z.infer<typeof saveHeadOfficeSchema>;

export const addBranchSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: z.string().trim().min(2).max(500),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});
export type AddBranchInput = z.infer<typeof addBranchSchema>;

export const removeBranchSchema = z.object({
  branchId: z.string().min(1),
});

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;
const EIGHTEEN_MONTHS_MS = 18 * 31 * 24 * 60 * 60 * 1000;

export const saveAcademicYearSchema = z
  .object({
    name: z.string().trim().min(3).max(40),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
    examModel: z.enum(EXAM_MODELS),
    defaultGradingScaleCode: z.string().trim().min(1),
  })
  .refine(
    (v) => new Date(v.endDate).getTime() > new Date(v.startDate).getTime(),
    { message: "End date must be after start date", path: ["endDate"] },
  )
  .refine(
    (v) => {
      const span = new Date(v.endDate).getTime() - new Date(v.startDate).getTime();
      return span >= SIX_MONTHS_MS && span <= EIGHTEEN_MONTHS_MS;
    },
    { message: "Academic year span should be 6–18 months", path: ["endDate"] },
  );
export type SaveAcademicYearInput = z.infer<typeof saveAcademicYearSchema>;

export const inviteFirstTeamMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(80),
  role: z.enum(TEAM_INVITE_ROLES),
  branchId: z.string().min(1).optional(),
});
export type InviteFirstTeamMemberInput = z.infer<typeof inviteFirstTeamMemberSchema>;
