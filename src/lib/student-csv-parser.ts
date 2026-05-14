// Student bulk-import CSV parser. Browser + server share this so the
// preview table and the server validation pass behave identically.
//
// Trim everything, accept BOM + CRLF + quoted commas (Papa handles
// those for us), match headers case-insensitively against the aliases
// table below. Per the product spec, only first_name / last_name /
// class_name are required — the rest are best-effort and skipped when
// blank or unparseable rather than failing the row.
import Papa from "papaparse";

export type ParsedRow = {
  rowIndex: number; // 1-based, matches what a spreadsheet user sees
  raw: Record<string, string>;
};

export type ParseError = {
  rowIndex: number;
  message: string;
};

export type NormalizedStudent = {
  firstName: string;
  lastName: string;
  className: string;
  sectionName: string | null;
  rollNumber: number | null;
  dateOfBirth: string | null; // YYYY-MM-DD
  gender: "male" | "female" | "other" | null;
  guardianName: string | null;
  guardianPhone: string | null;
  admissionDate: string | null; // YYYY-MM-DD
  address: string | null;
  cnic: string | null;
};

export type ValidationResult = {
  valid: boolean;
  errors: string[];
  normalized: NormalizedStudent | null;
};

export type ParseResult = {
  rows: ParsedRow[];
  errors: ParseError[];
};

export type ImportFileResult = {
  parsed: ParseResult;
  validated: Array<{
    rowIndex: number;
    raw: Record<string, string>;
    result: ValidationResult;
  }>;
  totals: { parsed: number; valid: number; invalid: number };
};

export const MAX_FILE_SIZE_BYTES = 1 * 1024 * 1024; // 1 MB

// Header aliases — the value is the canonical key on ParsedRow.raw.
// Keys are lowercased + whitespace-collapsed before lookup.
const HEADER_ALIASES: Record<string, keyof NormalizedStudent> = {
  first_name: "firstName",
  firstname: "firstName",
  "first name": "firstName",
  last_name: "lastName",
  lastname: "lastName",
  "last name": "lastName",
  class_name: "className",
  class: "className",
  classname: "className",
  section_name: "sectionName",
  section: "sectionName",
  sectionname: "sectionName",
  roll_number: "rollNumber",
  rollnumber: "rollNumber",
  roll: "rollNumber",
  date_of_birth: "dateOfBirth",
  dob: "dateOfBirth",
  "date of birth": "dateOfBirth",
  gender: "gender",
  sex: "gender",
  guardian_name: "guardianName",
  guardianname: "guardianName",
  "guardian name": "guardianName",
  parent_name: "guardianName",
  father_name: "guardianName",
  guardian_phone: "guardianPhone",
  guardianphone: "guardianPhone",
  parent_phone: "guardianPhone",
  phone: "guardianPhone",
  admission_date: "admissionDate",
  admissiondate: "admissionDate",
  "admission date": "admissionDate",
  address: "address",
  cnic: "cnic",
  b_form: "cnic",
  bform: "cnic",
  "b form": "cnic",
};

function normaliseHeader(h: string): keyof NormalizedStudent | null {
  const key = h.replace(/﻿/g, "").trim().toLowerCase();
  return HEADER_ALIASES[key] ?? null;
}

// Phone: Pakistani conventions. Accepts +92XXXXXXXXXX, 0092XXXXXXXXXX,
// 92XXXXXXXXXX, 03XXXXXXXXX (11-digit local). Spaces and dashes ignored.
// Returns the digits-only version when valid, null when not.
export function normalisePakistaniPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  if (!digits) return null;
  // +92 or 0092 or 92 prefix followed by 3XXXXXXXXX (10 digits).
  if (/^(\+92|0092|92)3\d{9}$/.test(digits)) {
    return "+92" + digits.replace(/^(\+92|0092|92)/, "");
  }
  // 03XXXXXXXXX → 11 digits total starting with 03.
  if (/^03\d{9}$/.test(digits)) {
    return "+92" + digits.slice(1);
  }
  // 11-digit landline-ish formats — accept loosely so reception doesn't
  // get blocked on edge cases.
  if (/^\d{10,12}$/.test(digits)) return digits;
  return null;
}

// Date: accepts DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, YYYY/MM/DD. Returns
// YYYY-MM-DD or null when unparseable. Two-digit years are rejected to
// avoid the "2024 vs 1924" ambiguity.
export function normaliseDate(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  // ISO-ish first
  let m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    return formatYmd(Number(y), Number(mo), Number(d));
  }
  // DD/MM/YYYY or DD-MM-YYYY
  m = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return formatYmd(Number(y), Number(mo), Number(d));
  }
  return null;
}

function formatYmd(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (year < 1900 || year > 2100) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year.toString().padStart(4, "0")}-${month
    .toString()
    .padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function normaliseGender(input: string): "male" | "female" | "other" | null {
  const v = input.trim().toLowerCase();
  if (!v) return null;
  if (v === "male" || v === "m") return "male";
  if (v === "female" || v === "f") return "female";
  if (v === "other" || v === "o") return "other";
  return null;
}

// Pakistani CNIC / B-form: 13 digits, sometimes hyphenated as
// XXXXX-XXXXXXX-X. We accept either and return null when the digit
// count is wrong.
function normaliseCNIC(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length !== 13) return null;
  return digits.replace(/^(\d{5})(\d{7})(\d{1})$/, "$1-$2-$3");
}

// Top-level CSV parse. Skips empty rows, treats the first row as
// headers, lowercases header names for alias lookup. Unknown headers
// land in raw under the literal column name so server validation can
// surface them — they're not currently consumed but the operator can
// see we read them.
export function parseStudentCSV(fileText: string): ParseResult {
  const cleaned = fileText.replace(/^﻿/, "");
  const result = Papa.parse<Record<string, string>>(cleaned, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.replace(/﻿/g, "").trim().toLowerCase(),
    dynamicTyping: false,
  });

  const errors: ParseError[] = [];
  for (const e of result.errors) {
    if (e.type === "FieldMismatch" && e.code === "TooFewFields") continue;
    errors.push({
      rowIndex: (e.row ?? 0) + 1,
      message: e.message,
    });
  }

  // Remap fields by alias and trim every value once. rowIndex is 1-based
  // and accounts for the header row being row 1 in the operator's view
  // (so the first data row is rowIndex 2).
  const rows: ParsedRow[] = [];
  result.data.forEach((row, idx) => {
    const remapped: Record<string, string> = {};
    let anyValue = false;
    for (const [k, v] of Object.entries(row)) {
      const value = (v ?? "").toString().trim();
      if (value) anyValue = true;
      const target = normaliseHeader(k);
      if (target) remapped[target] = value;
      else remapped[k] = value;
    }
    if (!anyValue) return;
    rows.push({ rowIndex: idx + 2, raw: remapped });
  });

  return { rows, errors };
}

// Per-row validation. Cross-checks against the branch's classes /
// sections (case-insensitive name match) when supplied; the caller can
// pass empty arrays to do a "format only" pass.
//
// The duplicate roll number check is across the *batch* — pass the
// running set of (className, sectionName, rollNumber) tuples seen so
// far and we'll flag the second occurrence.
export function validateStudentRow(
  row: ParsedRow,
  classes: Array<{
    id: string;
    name: string;
    branchId: string;
    sections: Array<{ id: string; name: string }>;
  }>,
  seenRolls: Set<string>,
): ValidationResult {
  const errors: string[] = [];
  const raw = row.raw;

  const firstName = (raw.firstName ?? "").trim();
  const lastName = (raw.lastName ?? "").trim();
  if (!firstName) errors.push("first_name is required");
  if (!lastName) errors.push("last_name is required");
  if (firstName.length > 50)
    errors.push("first_name longer than 50 characters");
  if (lastName.length > 50)
    errors.push("last_name longer than 50 characters");

  const classNameRaw = (raw.className ?? "").trim();
  if (!classNameRaw) errors.push("class_name is required");

  // Case-insensitive class lookup. If no classes supplied (client-side
  // preview before we know the branch's classes), skip the check.
  let matchedClass: (typeof classes)[number] | null = null;
  if (classNameRaw && classes.length > 0) {
    matchedClass =
      classes.find(
        (c) => c.name.toLowerCase() === classNameRaw.toLowerCase(),
      ) ?? null;
    if (!matchedClass) {
      errors.push(`class_name "${classNameRaw}" not found in this branch`);
    }
  }

  const sectionNameRaw = (raw.sectionName ?? "").trim();
  let matchedSection: { id: string; name: string } | null = null;
  if (sectionNameRaw && matchedClass) {
    matchedSection =
      matchedClass.sections.find(
        (s) => s.name.toLowerCase() === sectionNameRaw.toLowerCase(),
      ) ?? null;
    if (!matchedSection) {
      errors.push(
        `section "${sectionNameRaw}" not found in class "${matchedClass.name}"`,
      );
    }
  }

  let dateOfBirth: string | null = null;
  if (raw.dateOfBirth) {
    dateOfBirth = normaliseDate(raw.dateOfBirth);
    if (!dateOfBirth) {
      errors.push(
        `date_of_birth "${raw.dateOfBirth}" not a valid date (use DD/MM/YYYY or YYYY-MM-DD)`,
      );
    }
  }

  let admissionDate: string | null = null;
  if (raw.admissionDate) {
    admissionDate = normaliseDate(raw.admissionDate);
    if (!admissionDate) {
      errors.push(
        `admission_date "${raw.admissionDate}" not a valid date`,
      );
    }
  }

  let gender: "male" | "female" | "other" | null = null;
  if (raw.gender) {
    gender = normaliseGender(raw.gender);
    if (!gender) {
      errors.push(
        `gender "${raw.gender}" must be male / female / other (or m / f)`,
      );
    }
  }

  let guardianPhone: string | null = null;
  if (raw.guardianPhone) {
    guardianPhone = normalisePakistaniPhone(raw.guardianPhone);
    if (!guardianPhone) {
      errors.push(
        `guardian_phone "${raw.guardianPhone}" not a recognised Pakistani number`,
      );
    }
  }

  let cnic: string | null = null;
  if (raw.cnic) {
    cnic = normaliseCNIC(raw.cnic);
    if (!cnic) {
      errors.push(`cnic "${raw.cnic}" must be 13 digits`);
    }
  }

  let rollNumber: number | null = null;
  if (raw.rollNumber) {
    const n = Number(raw.rollNumber);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
      errors.push(`roll_number "${raw.rollNumber}" must be a positive integer`);
    } else {
      rollNumber = n;
      const key = `${classNameRaw.toLowerCase()}::${sectionNameRaw.toLowerCase()}::${n}`;
      if (seenRolls.has(key)) {
        errors.push(
          `roll_number ${n} appears twice in this CSV for "${classNameRaw}${
            sectionNameRaw ? " / " + sectionNameRaw : ""
          }"`,
        );
      } else {
        seenRolls.add(key);
      }
    }
  }

  const guardianName = (raw.guardianName ?? "").trim() || null;
  const address = (raw.address ?? "").trim() || null;

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      firstName,
      lastName,
      className: classNameRaw,
      sectionName: sectionNameRaw || null,
      rollNumber,
      dateOfBirth,
      gender,
      guardianName,
      guardianPhone,
      admissionDate,
      address,
      cnic,
    },
  };
}

// Browser entry point: reads a File, enforces the size cap, parses,
// and validates against the provided classes list.
export async function parseImportFile(
  file: File,
  classes: Array<{
    id: string;
    name: string;
    branchId: string;
    sections: Array<{ id: string; name: string }>;
  }>,
): Promise<ImportFileResult> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File is ${(file.size / 1024 / 1024).toFixed(2)} MB — limit is 1 MB.`,
    );
  }
  const text = await file.text();
  const parsed = parseStudentCSV(text);
  const seenRolls = new Set<string>();
  const validated = parsed.rows.map((row) => ({
    rowIndex: row.rowIndex,
    raw: row.raw,
    result: validateStudentRow(row, classes, seenRolls),
  }));
  const valid = validated.filter((v) => v.result.valid).length;
  return {
    parsed,
    validated,
    totals: {
      parsed: parsed.rows.length,
      valid,
      invalid: validated.length - valid,
    },
  };
}

// Sample CSV the download-template button hands the user. Two example
// rows so the headers map cleanly and the operator sees the expected
// formats before they start.
export const SAMPLE_CSV_HEADERS = [
  "first_name",
  "last_name",
  "class_name",
  "section_name",
  "roll_number",
  "date_of_birth",
  "gender",
  "guardian_name",
  "guardian_phone",
  "admission_date",
  "address",
  "cnic",
] as const;

export const SAMPLE_CSV_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  [
    "Ali",
    "Khan",
    "Grade 3",
    "A",
    "5",
    "12/04/2015",
    "male",
    "Ahmad Khan",
    "0300-1234567",
    "01/04/2026",
    "House 12, Street 5, Lahore",
    "35202-1234567-8",
  ],
  [
    "Ayesha",
    "Malik",
    "Grade 3",
    "B",
    "12",
    "2015-08-22",
    "female",
    "Imran Malik",
    "+923011234567",
    "",
    "",
    "",
  ],
];

export function buildSampleCsv(): string {
  const escape = (cell: string) =>
    /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  const lines = [
    SAMPLE_CSV_HEADERS.join(","),
    ...SAMPLE_CSV_ROWS.map((r) => r.map(escape).join(",")),
  ];
  return lines.join("\n") + "\n";
}
