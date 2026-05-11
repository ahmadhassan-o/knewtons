// Shared formatters for audit-log rows. Used by the institution-wide
// owner audit log, the branch-scoped audit log, and the recent-activity
// card on a branch summary so all three render identical labels.

const VERB_MAP: Record<string, string> = {
  created: "created",
  updated: "updated",
  deleted: "deleted",
  restored: "restored",
  transferred: "transferred",
  withdrawn: "withdrawn",
  cancelled: "cancelled",
  generated: "generated",
  recorded: "recorded",
  reversed: "reversed",
  invited: "invited",
  removed: "removed",
  applied: "applied",
  status_changed: "status changed",
  bulk_marked: "bulk marked",
  session_locked: "session locked",
  device_added: "device added",
  published: "published",
  unpublished: "unpublished",
  bulk_entered: "bulk entered",
  sent: "sent",
  bulk_sent: "bulk sent",
  bulk_sent_results: "result alerts sent",
  template_created: "template created",
  template_updated: "template updated",
  template_deactivated: "template deactivated",
  template_cloned: "template cloned",
  fee_reminders_run: "fee reminders run",
  fee_reminders_completed: "fee reminders run",
  fee_reminders_failed: "fee reminder failure",
  signed_in: "signed in",
  signed_out: "signed out",
  signin_failed: "sign-in failed",
  credentials_set: "login credentials set",
  password_reset: "password reset",
  login_toggled: "login toggled",
};

const DOMAIN_MAP: Record<string, string> = {
  student: "Student",
  staff: "Staff",
  voucher: "Voucher",
  voucher_batch: "Voucher batch",
  payment: "Payment",
  branch: "Branch",
  tenant: "Tenant",
  team: "Team member",
  feeTemplate: "Fee template",
  announcement: "Announcement",
  attendance: "Attendance",
  exam: "Exam",
  marks: "Marks",
  communication: "Communication",
  notification_settings: "Notification settings",
  cron: "Cron:",
};

export function formatAuditAction(action: string): string {
  const [domain, verb] = action.split(".");
  if (!verb) return action;
  return `${DOMAIN_MAP[domain] ?? domain} ${VERB_MAP[verb] ?? verb}`;
}

export const AUDIT_ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  branch_admin: "Branch admin",
  accountant: "Accountant",
  receptionist: "Receptionist",
  academic_coordinator: "Academic",
  teacher: "Teacher",
  class_teacher: "Class teacher",
  hr: "HR",
};

export function prettyJsonOrRaw(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}
