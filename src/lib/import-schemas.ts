// Zod schemas for the student CSV bulk-import flow. The wizard maps source
// CSV columns onto these field names; validation runs first against the
// row schema (formats, enum values), then a server-side pass cross-checks
// class / section names against the branch's active classes and detects
// siblings within the batch.
import { z } from "zod";

const ID_RE = /^\d{5}-\d{7}-\d$/;

// We accept several common date shapes from spreadsheets and normalise to
// YYYY-MM-DD. Invalid dates get a Zod error.
const dateString = z
  .string()
  .trim()
  .refine((v) => !!v && !Number.isNaN(new Date(v).getTime()), "Invalid date")
  .transform((v) => new Date(v).toISOString().slice(0, 10));

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .refine(
    (v) => !v || !Number.isNaN(new Date(v).getTime()),
    "Invalid date",
  )
  .transform((v) =>
    v ? new Date(v).toISOString().slice(0, 10) : undefined,
  );

const genderString = z
  .string()
  .trim()
  .transform((v) => v.toLowerCase())
  .refine((v) => ["male", "female", "other", "m", "f"].includes(v), {
    message: "Gender must be male / female / other",
  })
  .transform((v) => (v === "m" ? "male" : v === "f" ? "female" : v) as
    | "male"
    | "female"
    | "other");

const optionalIdLike = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || ID_RE.test(v), "Use the format XXXXX-XXXXXXX-X");

export const importGuardianSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  relationship: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .refine(
      (v) =>
        [
          "father",
          "mother",
          "brother",
          "sister",
          "uncle",
          "aunt",
          "grandfather",
          "grandmother",
          "guardian",
          "other",
        ].includes(v),
      "Unknown relationship",
    ),
  phone: z.string().trim().min(5).max(40),
  cnic: optionalIdLike,
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /.+@.+\..+/.test(v),
      "Invalid email",
    ),
});

export const importStudentRowSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  dateOfBirth: dateString,
  gender: genderString,
  bForm: optionalIdLike,
  religion: z.string().trim().max(40).optional(),
  bloodGroup: z.string().trim().max(8).optional(),
  address: z.string().trim().max(500).optional(),
  className: z.string().trim().max(50).optional(),
  sectionName: z.string().trim().max(50).optional(),
  rollNumber: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "" || v === null) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    }),
  admissionDate: optionalDateString,
  previousSchool: z.string().trim().max(200).optional(),
  medicalNotes: z.string().trim().max(2000).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
  guardian1: importGuardianSchema,
  guardian2: importGuardianSchema.partial().optional(),
});

export type ImportStudentRow = z.infer<typeof importStudentRowSchema>;

export const TARGET_FIELDS = [
  { key: "firstName", label: "First Name", required: true },
  { key: "lastName", label: "Last Name", required: true },
  { key: "dateOfBirth", label: "Date of Birth", required: true },
  { key: "gender", label: "Gender", required: true },
  { key: "bForm", label: "B-Form", required: false },
  { key: "religion", label: "Religion", required: false },
  { key: "bloodGroup", label: "Blood Group", required: false },
  { key: "address", label: "Address", required: false },
  { key: "className", label: "Class Name", required: false },
  { key: "sectionName", label: "Section Name", required: false },
  { key: "rollNumber", label: "Roll Number", required: false },
  { key: "admissionDate", label: "Admission Date", required: false },
  { key: "previousSchool", label: "Previous School", required: false },
  { key: "medicalNotes", label: "Medical Notes", required: false },
  { key: "emergencyContact", label: "Emergency Contact", required: false },
  {
    key: "guardian1FirstName",
    label: "Guardian 1 First Name",
    required: true,
  },
  { key: "guardian1LastName", label: "Guardian 1 Last Name", required: true },
  {
    key: "guardian1Relationship",
    label: "Guardian 1 Relationship",
    required: true,
  },
  { key: "guardian1Phone", label: "Guardian 1 Phone", required: true },
  { key: "guardian1Cnic", label: "Guardian 1 CNIC", required: false },
  { key: "guardian1Email", label: "Guardian 1 Email", required: false },
  {
    key: "guardian2FirstName",
    label: "Guardian 2 First Name",
    required: false,
  },
  {
    key: "guardian2LastName",
    label: "Guardian 2 Last Name",
    required: false,
  },
  {
    key: "guardian2Relationship",
    label: "Guardian 2 Relationship",
    required: false,
  },
  { key: "guardian2Phone", label: "Guardian 2 Phone", required: false },
] as const;

export type TargetFieldKey = (typeof TARGET_FIELDS)[number]["key"];

export const CSV_TEMPLATE_HEADERS = [
  "first_name",
  "last_name",
  "date_of_birth",
  "gender",
  "b_form",
  "religion",
  "blood_group",
  "address",
  "class_name",
  "section_name",
  "roll_number",
  "admission_date",
  "previous_school",
  "medical_notes",
  "emergency_contact",
  "guardian1_first_name",
  "guardian1_last_name",
  "guardian1_relationship",
  "guardian1_phone",
  "guardian1_cnic",
  "guardian1_email",
  "guardian2_first_name",
  "guardian2_last_name",
  "guardian2_relationship",
  "guardian2_phone",
] as const;

export const CSV_TEMPLATE_EXAMPLE = [
  "Ali",
  "Khan",
  "2015-04-12",
  "male",
  "35202-1234567-8",
  "Islam",
  "B+",
  "House 12, Street 5, Lahore",
  "Grade 3",
  "A",
  "5",
  "2026-04-01",
  "Beaconhouse",
  "None",
  "Aunt Sara — 0300-1234567",
  "Ahmad",
  "Khan",
  "father",
  "0300-1234567",
  "35202-9876543-2",
  "ahmad@example.com",
  "Sara",
  "Khan",
  "mother",
  "0301-7654321",
] as const;

export const CSV_HEADER_ALIASES: Record<string, TargetFieldKey> = {
  first_name: "firstName",
  firstname: "firstName",
  "first name": "firstName",
  last_name: "lastName",
  lastname: "lastName",
  "last name": "lastName",
  date_of_birth: "dateOfBirth",
  dob: "dateOfBirth",
  "date of birth": "dateOfBirth",
  gender: "gender",
  sex: "gender",
  b_form: "bForm",
  bform: "bForm",
  "b form": "bForm",
  religion: "religion",
  blood_group: "bloodGroup",
  bloodgroup: "bloodGroup",
  "blood group": "bloodGroup",
  address: "address",
  class_name: "className",
  class: "className",
  classname: "className",
  section_name: "sectionName",
  section: "sectionName",
  sectionname: "sectionName",
  roll_number: "rollNumber",
  rollnumber: "rollNumber",
  roll: "rollNumber",
  admission_date: "admissionDate",
  admissiondate: "admissionDate",
  previous_school: "previousSchool",
  previousschool: "previousSchool",
  medical_notes: "medicalNotes",
  medicalnotes: "medicalNotes",
  emergency_contact: "emergencyContact",
  emergencycontact: "emergencyContact",
  guardian1_first_name: "guardian1FirstName",
  guardian1_firstname: "guardian1FirstName",
  guardian1_last_name: "guardian1LastName",
  guardian1_lastname: "guardian1LastName",
  guardian1_relationship: "guardian1Relationship",
  guardian1_phone: "guardian1Phone",
  guardian1_cnic: "guardian1Cnic",
  guardian1_email: "guardian1Email",
  guardian2_first_name: "guardian2FirstName",
  guardian2_firstname: "guardian2FirstName",
  guardian2_last_name: "guardian2LastName",
  guardian2_lastname: "guardian2LastName",
  guardian2_relationship: "guardian2Relationship",
  guardian2_phone: "guardian2Phone",
};

export function autoMapHeader(header: string): TargetFieldKey | null {
  const norm = header.trim().toLowerCase();
  return CSV_HEADER_ALIASES[norm] ?? null;
}
