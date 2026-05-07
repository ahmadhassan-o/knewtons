// Template interpolation. `{{variable}}` placeholders are replaced with
// the matching value. Unknown variables are deliberately left in place
// (with the braces) so the operator can spot a typo in the template
// rather than the recipient receiving a half-rendered "Welcome ".
//
// We expose the per-category variable list as the source of truth for
// the compose UI's "Available variables" panel and the per-template
// preview. Adding a new variable means: (a) interpolating it at the
// call site, (b) listing it here.

export type TemplateCategory =
  | "fee_reminder"
  | "attendance_alert"
  | "exam_result"
  | "welcome"
  | "general"
  | "custom";

export function interpolateTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      const value = variables[key];
      if (value === null || value === undefined) return match;
      return String(value);
    }
    return match;
  });
}

const VARIABLES_BY_CATEGORY: Record<TemplateCategory, string[]> = {
  fee_reminder: [
    "studentName",
    "parentName",
    "voucherNumber",
    "amount",
    "dueDate",
    "branchName",
    "schoolName",
  ],
  attendance_alert: [
    "studentName",
    "parentName",
    "date",
    "branchName",
    "schoolName",
  ],
  exam_result: [
    "studentName",
    "parentName",
    "examName",
    "percentage",
    "grade",
    "position",
    "branchName",
    "schoolName",
  ],
  welcome: [
    "studentName",
    "parentName",
    "branchName",
    "schoolName",
  ],
  general: ["studentName", "parentName", "branchName", "schoolName"],
  custom: ["studentName", "parentName", "branchName", "schoolName"],
};

export function getAvailableVariables(category: TemplateCategory): string[] {
  return VARIABLES_BY_CATEGORY[category] ?? [];
}

// Sample data for the template preview tooling — uses recognisably
// fake values so admins instantly see they're looking at preview text,
// not a real send.
export function sampleVariablesFor(
  category: TemplateCategory,
): Record<string, string> {
  return {
    studentName: "Ahmed Khan",
    parentName: "Mr. Khan",
    voucherNumber: "VCH-1042",
    amount: "12,500",
    dueDate: "10 Jun 2026",
    examName: "First Term Exam 2026",
    percentage: "82.5",
    grade: "A",
    position: "3",
    date: "10 Jun 2026",
    branchName: "Johar Town Campus",
    schoolName: "Knewtons Academy",
    ...(category === "custom" ? {} : {}),
  };
}
