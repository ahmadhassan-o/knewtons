// Role → permission matrix. The owner shell uses this to filter sidebar
// items and gate page-level actions; tRPC procedures use requirePermission()
// for the server-side check. One source of truth for both sides.
//
// As features land we'll grow this matrix — keep the keys narrow and
// behaviour-named ("manage_team") rather than route-named ("edit_team_page")
// so we don't have to rewrite call-sites when the routes change.
//
// Students and parents have NO management permissions. Their access to
// "their own data" (e.g. parent viewing their child's fee voucher) is
// handled per-feature by row-level scoping, not by this matrix.
import { TRPCError } from "@trpc/server";

export type Role =
  | "owner"
  | "branch_admin"
  | "accountant"
  | "receptionist"
  | "academic_coordinator"
  | "teacher"
  | "class_teacher"
  | "hr"
  | "student"
  | "parent";

export type Permission =
  | "manage_institution"
  | "manage_branches"
  | "manage_team"
  | "manage_subscription"
  | "view_dashboard"
  | "view_students"
  | "manage_students"
  | "view_fees"
  | "manage_fees"
  | "view_attendance"
  | "manage_attendance"
  | "view_exams"
  | "manage_exams"
  | "view_reports"
  | "manage_communications";

const PERMISSIONS_BY_ROLE: Record<Role, Permission[]> = {
  owner: [
    "manage_institution",
    "manage_branches",
    "manage_team",
    "manage_subscription",
    "view_dashboard",
    "view_students",
    "manage_students",
    "view_fees",
    "manage_fees",
    "view_attendance",
    "manage_attendance",
    "view_exams",
    "manage_exams",
    "view_reports",
    "manage_communications",
  ],
  branch_admin: [
    // manage_team is unlocked here; the team router enforces "own branch
    // only" at the procedure level (a branch admin cannot mutate a member
    // assigned to a different branch).
    "manage_team",
    "view_dashboard",
    "view_students",
    "manage_students",
    "view_fees",
    "manage_fees",
    "view_attendance",
    "manage_attendance",
    "view_exams",
    "manage_exams",
    "view_reports",
    "manage_communications",
  ],
  accountant: [
    "view_dashboard",
    "view_students",
    "view_fees",
    "manage_fees",
    "view_reports",
  ],
  receptionist: [
    "view_dashboard",
    "view_students",
    "manage_students",
    "view_fees",
    "view_attendance",
    "manage_attendance",
    "manage_communications",
  ],
  academic_coordinator: [
    "view_dashboard",
    "view_students",
    "view_attendance",
    "manage_attendance",
    "view_exams",
    "manage_exams",
    "view_reports",
    "manage_communications",
  ],
  teacher: [
    "view_dashboard",
    "view_students",
    "view_attendance",
    "manage_attendance",
    "view_exams",
  ],
  class_teacher: [
    "view_dashboard",
    "view_students",
    "view_attendance",
    "manage_attendance",
    "view_exams",
    "manage_exams",
    "view_reports",
  ],
  hr: ["manage_team", "view_dashboard"],
  student: ["view_dashboard"],
  parent: ["view_dashboard"],
};

export function rolePermissions(role: Role): Permission[] {
  return PERMISSIONS_BY_ROLE[role] ?? [];
}

export function hasPermission(role: Role, perm: Permission): boolean {
  return PERMISSIONS_BY_ROLE[role]?.includes(perm) ?? false;
}

// Server-side guard. The caller passes the resolved role from the tRPC
// context (ctx.currentMembership.role).
export function requirePermission(
  role: Role | null | undefined,
  perm: Permission,
): void {
  if (!role || !hasPermission(role, perm)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `Missing permission: ${perm}`,
    });
  }
}

// Roles a given role is allowed to assign when inviting / changing role.
// Owners can mint anyone except other owners (an additional owner needs
// to be promoted via the platform admin or a future ownership-transfer
// flow). Branch admins can only assign non-managerial line roles.
export function assignableRoles(requester: Role): Role[] {
  if (requester === "owner") {
    return [
      "branch_admin",
      "accountant",
      "receptionist",
      "academic_coordinator",
      "teacher",
      "class_teacher",
      "hr",
    ];
  }
  if (requester === "branch_admin" || requester === "hr") {
    return [
      "accountant",
      "receptionist",
      "academic_coordinator",
      "teacher",
      "class_teacher",
    ];
  }
  return [];
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  branch_admin: "Branch Admin",
  accountant: "Accountant",
  receptionist: "Receptionist",
  academic_coordinator: "Academic Coordinator",
  teacher: "Teacher",
  class_teacher: "Class Teacher",
  hr: "HR",
  student: "Student",
  parent: "Parent",
};
