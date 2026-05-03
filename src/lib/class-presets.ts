// Hard-coded class structure templates surfaced in the "Quick add presets"
// dialog and step 2 of the branch creation wizard. Not stored in the DB —
// they're a curated list of common Pakistani school models, applied via
// class.bulkCreate. Owners are free to edit / delete what gets created
// after the fact; presets are a starting point, not a constraint.
//
// Conventions:
//   level — 0 = pre-school, 1..10 = school grades, 11..12 = intermediate
//           (FSc / A Level), 13 = A2. The number drives default sort order
//           and downstream classification (board mapping later on).
//   shift — defaults to "all_day" unless the preset explicitly needs to
//           split into morning/evening shifts (none today).

export type PresetSection = {
  name: string;
  capacity?: number;
};

export type PresetClass = {
  name: string;
  level: number;
  shift?: "morning" | "evening" | "all_day";
  sections: PresetSection[];
};

export type ClassPreset = {
  id: string;
  name: string;
  description: string;
  classes: PresetClass[];
};

// Pre-school + Primary block reused across the school presets so we don't
// duplicate the eight rows.
const PRE_SCHOOL_AND_PRIMARY: PresetClass[] = [
  { name: "Playgroup", level: 0, sections: [{ name: "A" }] },
  { name: "Nursery", level: 0, sections: [{ name: "A" }] },
  { name: "KG", level: 0, sections: [{ name: "A" }] },
  { name: "Class 1", level: 1, sections: [{ name: "A" }] },
  { name: "Class 2", level: 2, sections: [{ name: "A" }] },
  { name: "Class 3", level: 3, sections: [{ name: "A" }] },
  { name: "Class 4", level: 4, sections: [{ name: "A" }] },
  { name: "Class 5", level: 5, sections: [{ name: "A" }] },
];

export const CLASS_PRESETS: ClassPreset[] = [
  {
    id: "pre-school-primary",
    name: "Pre-school + Primary (Pakistan)",
    description:
      "Playgroup through Class 5 — single-section setup, ideal for a smaller campus.",
    classes: PRE_SCHOOL_AND_PRIMARY,
  },
  {
    id: "full-school-k10",
    name: "Full school K–10",
    description:
      "Pre-school through Class 10 — middle and high school classes get an A and B section.",
    classes: [
      ...PRE_SCHOOL_AND_PRIMARY,
      { name: "Class 6", level: 6, sections: [{ name: "A" }, { name: "B" }] },
      { name: "Class 7", level: 7, sections: [{ name: "A" }, { name: "B" }] },
      { name: "Class 8", level: 8, sections: [{ name: "A" }, { name: "B" }] },
      { name: "Class 9", level: 9, sections: [{ name: "A" }, { name: "B" }] },
      { name: "Class 10", level: 10, sections: [{ name: "A" }, { name: "B" }] },
    ],
  },
  {
    id: "intermediate-fsc-college",
    name: "Intermediate / FSc College",
    description:
      "Two-year FSc Pre-Med, Pre-Engineering, ICS, and ICom programs — the standard Pakistani intermediate model.",
    classes: [
      {
        name: "FSc Pre-Med Year 1",
        level: 11,
        sections: [{ name: "A" }, { name: "B" }],
      },
      {
        name: "FSc Pre-Med Year 2",
        level: 12,
        sections: [{ name: "A" }, { name: "B" }],
      },
      {
        name: "FSc Pre-Engineering Year 1",
        level: 11,
        sections: [{ name: "A" }, { name: "B" }],
      },
      {
        name: "FSc Pre-Engineering Year 2",
        level: 12,
        sections: [{ name: "A" }, { name: "B" }],
      },
      { name: "ICS Year 1", level: 11, sections: [{ name: "A" }] },
      { name: "ICS Year 2", level: 12, sections: [{ name: "A" }] },
      { name: "ICom Year 1", level: 11, sections: [{ name: "A" }] },
      { name: "ICom Year 2", level: 12, sections: [{ name: "A" }] },
    ],
  },
  {
    id: "cambridge-o-a-level",
    name: "Cambridge O+A Level",
    description:
      "Cambridge International — three years of O Level followed by AS and A2.",
    classes: [
      {
        name: "O Level Year 1",
        level: 9,
        sections: [{ name: "A" }, { name: "B" }],
      },
      {
        name: "O Level Year 2",
        level: 10,
        sections: [{ name: "A" }, { name: "B" }],
      },
      {
        name: "O Level Year 3",
        level: 11,
        sections: [{ name: "A" }, { name: "B" }],
      },
      { name: "AS Level", level: 12, sections: [{ name: "A" }] },
      { name: "A2 Level", level: 13, sections: [{ name: "A" }] },
    ],
  },
];

export function getPresetById(id: string): ClassPreset | undefined {
  return CLASS_PRESETS.find((p) => p.id === id);
}
