// Attendance router. Daily marking is the spine; reports + device hooks
// build off the same record table.
//
// Permission split: marking + viewing live behind manage_attendance /
// view_attendance (line roles + branch admins). lock/unlock require
// manage_branches because they're "supervisor" actions — a teacher
// shouldn't be able to lock their own session and then complain that it
// can't be edited. Device CRUD also requires manage_branches.
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  between,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { router, tenantProcedure } from "../trpc";
import { branches } from "@/db/schema/branches";
import { classes, sections } from "@/db/schema/classes";
import { academicYears } from "@/db/schema/academics";
import { students } from "@/db/schema/people";
import { users } from "@/db/schema/auth";
import {
  attendanceSessions,
  attendanceRecords,
  attendanceDevices,
  attendanceStatusEnum,
} from "@/db/schema/attendance";
import { hashApiKey, generateApiKey } from "@/lib/api-key";
import { requirePermission, type Role } from "@/lib/permissions";
import { logAction } from "@/lib/audit";
import { fireAbsenceAlerts } from "@/lib/absence-alert-trigger";

const STATUS_VALUES = [
  "present",
  "absent",
  "late",
  "half_day",
  "excused",
  "not_marked",
] as const;
const statusEnum = z.enum(STATUS_VALUES);
const markableStatusEnum = z.enum([
  "present",
  "absent",
  "late",
  "half_day",
  "excused",
]);

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function ensureBranchInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  branchId: string,
): Promise<void> {
  const [row] = await database
    .select({ id: branches.id })
    .from(branches)
    .where(
      and(eq(branches.id, branchId), eq(branches.institutionId, institutionId)),
    )
    .limit(1);
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Branch not found." });
}

async function getSessionInTenant(
  database: typeof import("@/db").db,
  institutionId: string,
  sessionId: string,
) {
  const [row] = await database
    .select({ session: attendanceSessions, branch: branches })
    .from(attendanceSessions)
    .innerJoin(branches, eq(branches.id, attendanceSessions.branchId))
    .where(
      and(
        eq(attendanceSessions.id, sessionId),
        eq(branches.institutionId, institutionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function resolveActiveYearId(
  database: typeof import("@/db").db,
  institutionId: string,
): Promise<string> {
  const [row] = await database
    .select({ id: academicYears.id })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.institutionId, institutionId),
        eq(academicYears.isActive, true),
      ),
    )
    .orderBy(desc(academicYears.createdAt))
    .limit(1);
  if (!row)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No active academic year configured.",
    });
  return row.id;
}

export const attendanceRouter = router({
  // Idempotent: returns the existing session for the (section, date) or
  // creates a fresh one with one not_marked row per enrolled student. The
  // marking grid calls this before rendering — first hit creates, every
  // subsequent hit just reads.
  getOrCreateSession: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        sectionId: z.string().min(1),
        date: z.coerce.date(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const dateIso = isoDate(input.date);

      const [section] = await ctx.db
        .select({
          section: sections,
          class: classes,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(classes.branchId, input.branchId),
          ),
        )
        .limit(1);
      if (!section)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Section not in this branch.",
        });

      const [existing] = await ctx.db
        .select()
        .from(attendanceSessions)
        .where(
          and(
            eq(attendanceSessions.sectionId, input.sectionId),
            eq(attendanceSessions.date, dateIso),
          ),
        )
        .limit(1);
      if (existing) return existing;

      const yearId = await resolveActiveYearId(
        ctx.db,
        ctx.currentInstitution.id,
      );

      // Pre-populate one record per enrolled student in the section.
      const enrolledStudents = await ctx.db
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.currentSectionId, input.sectionId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      const created = await ctx.db.transaction(async (tx) => {
        const [session] = await tx
          .insert(attendanceSessions)
          .values({
            branchId: input.branchId,
            classId: section.class.id,
            sectionId: input.sectionId,
            academicYearId: yearId,
            date: dateIso,
            markedByUserId: ctx.user.id,
          })
          .returning();
        if (!session) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        if (enrolledStudents.length > 0) {
          await tx.insert(attendanceRecords).values(
            enrolledStudents.map((s) => ({
              sessionId: session.id,
              studentId: s.id,
              status: "not_marked" as const,
            })),
          );
        }
        return session;
      });

      return created;
    }),

  getSession: tenantProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      const found = await getSessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sessionId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });

      const [klass] = await ctx.db
        .select()
        .from(classes)
        .where(eq(classes.id, found.session.classId))
        .limit(1);
      const [section] = await ctx.db
        .select()
        .from(sections)
        .where(eq(sections.id, found.session.sectionId))
        .limit(1);

      const records = await ctx.db
        .select({
          record: attendanceRecords,
          student: {
            id: students.id,
            firstName: students.firstName,
            lastName: students.lastName,
            rollNumber: students.rollNumber,
            photoUrl: students.photoUrl,
            grNumber: students.grNumber,
          },
        })
        .from(attendanceRecords)
        .innerJoin(students, eq(students.id, attendanceRecords.studentId))
        .where(eq(attendanceRecords.sessionId, found.session.id))
        .orderBy(asc(students.rollNumber), asc(students.firstName));

      const [markedBy] = found.session.markedByUserId
        ? await ctx.db
            .select({ id: users.id, name: users.name, email: users.email })
            .from(users)
            .where(eq(users.id, found.session.markedByUserId))
            .limit(1)
        : [null];

      return {
        session: found.session,
        class: klass ?? null,
        section: section ?? null,
        markedBy: markedBy ?? null,
        records,
      };
    }),

  markStudent: tenantProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        studentId: z.string().min(1),
        status: markableStatusEnum,
        arrivalTime: z
          .string()
          .regex(/^\d{2}:\d{2}(?::\d{2})?$/)
          .nullable()
          .optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_attendance");

      const found = await getSessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sessionId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.session.lockStatus === "locked") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Session is locked. Ask a manager to unlock before editing.",
        });
      }

      const [updated] = await ctx.db
        .update(attendanceRecords)
        .set({
          status: input.status,
          arrivalTime:
            input.arrivalTime === undefined ? undefined : input.arrivalTime,
          notes: input.notes === undefined ? undefined : input.notes,
          markedAt: new Date(),
          markedVia: "manual",
        })
        .where(
          and(
            eq(attendanceRecords.sessionId, input.sessionId),
            eq(attendanceRecords.studentId, input.studentId),
          ),
        )
        .returning();
      if (!updated)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Student not in this session.",
        });

      // Touch the session so the dashboard "marked X minutes ago" stays
      // accurate even when individual records are flipped.
      await ctx.db
        .update(attendanceSessions)
        .set({ updatedAt: new Date() })
        .where(eq(attendanceSessions.id, input.sessionId));

      return updated;
    }),

  bulkMark: tenantProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        status: markableStatusEnum,
        studentIds: z.array(z.string().min(1)).optional(),
        excludeStudentIds: z.array(z.string().min(1)).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_attendance");

      const found = await getSessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sessionId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      if (found.session.lockStatus === "locked") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Session is locked.",
        });
      }

      const allRecords = await ctx.db
        .select({
          id: attendanceRecords.id,
          studentId: attendanceRecords.studentId,
        })
        .from(attendanceRecords)
        .where(eq(attendanceRecords.sessionId, input.sessionId));

      const targetIds = new Set<string>();
      if (input.studentIds && input.studentIds.length > 0) {
        for (const id of input.studentIds) targetIds.add(id);
      } else {
        const exclude = new Set(input.excludeStudentIds ?? []);
        for (const r of allRecords) {
          if (!exclude.has(r.studentId)) targetIds.add(r.studentId);
        }
      }
      if (targetIds.size === 0) return { updated: 0 };

      const ids = Array.from(targetIds);
      const result = await ctx.db
        .update(attendanceRecords)
        .set({
          status: input.status,
          markedAt: new Date(),
          markedVia: "manual",
        })
        .where(
          and(
            eq(attendanceRecords.sessionId, input.sessionId),
            inArray(attendanceRecords.studentId, ids),
          ),
        )
        .returning({ id: attendanceRecords.id });

      await ctx.db
        .update(attendanceSessions)
        .set({ updatedAt: new Date() })
        .where(eq(attendanceSessions.id, input.sessionId));

      await logAction({
        ctx,
        action: "attendance.bulk_marked",
        entityType: "attendance_session",
        entityId: input.sessionId,
        branchId: found.session.branchId,
        details: { status: input.status, count: result.length },
      });

      return { updated: result.length };
    }),

  lockSession: tenantProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_attendance");
      const found = await getSessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sessionId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(attendanceSessions)
        .set({ lockStatus: "locked", updatedAt: new Date() })
        .where(eq(attendanceSessions.id, input.sessionId))
        .returning();

      await logAction({
        ctx,
        action: "attendance.session_locked",
        entityType: "attendance_session",
        entityId: input.sessionId,
        branchId: found.session.branchId,
      });

      // Fan absence alerts to primary guardians of absent students.
      // Non-blocking — failure here doesn't undo the lock.
      void fireAbsenceAlerts({
        db: ctx.db,
        institutionId: ctx.currentInstitution.id,
        branchId: found.session.branchId,
        sessionId: input.sessionId,
      });

      return updated;
    }),

  unlockSession: tenantProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const found = await getSessionInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.sessionId,
      );
      if (!found) throw new TRPCError({ code: "NOT_FOUND" });
      const [updated] = await ctx.db
        .update(attendanceSessions)
        .set({ lockStatus: "open", updatedAt: new Date() })
        .where(eq(attendanceSessions.id, input.sessionId))
        .returning();
      return updated;
    }),

  // Today-only quick lookup so the "Today's marking" grid can render
  // pre-existing sessions without an N+1 storm.
  todaySessionsForBranch: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const today = isoDate(new Date());

      const [yearRow] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.institutionId, ctx.currentInstitution.id),
            eq(academicYears.isActive, true),
          ),
        )
        .limit(1);
      if (!yearRow) return [];

      const sectionRows = await ctx.db
        .select({
          section: sections,
          class: classes,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, yearRow.id),
            eq(classes.isActive, true),
            eq(sections.isActive, true),
          ),
        )
        .orderBy(asc(classes.level), asc(classes.name), asc(sections.name));

      if (sectionRows.length === 0) return [];

      const sectionIds = sectionRows.map((r) => r.section.id);

      // Existing sessions for today
      const todaySessions = await ctx.db
        .select()
        .from(attendanceSessions)
        .where(
          and(
            inArray(attendanceSessions.sectionId, sectionIds),
            eq(attendanceSessions.date, today),
          ),
        );
      const sessionBySectionId = new Map(
        todaySessions.map((s) => [s.sectionId, s]),
      );

      // Per-section student counts + marked counts
      const enrolled = await ctx.db
        .select({
          sectionId: students.currentSectionId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(students)
        .where(
          and(
            inArray(students.currentSectionId, sectionIds),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .groupBy(students.currentSectionId);
      const enrolledMap = new Map<string, number>();
      for (const r of enrolled)
        if (r.sectionId) enrolledMap.set(r.sectionId, Number(r.n));

      const markedCounts = todaySessions.length
        ? await ctx.db
            .select({
              sessionId: attendanceRecords.sessionId,
              n: sql<string>`count(*)::int`.as("n"),
            })
            .from(attendanceRecords)
            .where(
              and(
                inArray(
                  attendanceRecords.sessionId,
                  todaySessions.map((s) => s.id),
                ),
                sql`${attendanceRecords.status} != 'not_marked'`,
              ),
            )
            .groupBy(attendanceRecords.sessionId)
        : [];
      const markedMap = new Map<string, number>();
      for (const r of markedCounts) markedMap.set(r.sessionId, Number(r.n));

      return sectionRows.map((r) => {
        const session = sessionBySectionId.get(r.section.id) ?? null;
        const totalEnrolled = enrolledMap.get(r.section.id) ?? 0;
        const marked = session ? markedMap.get(session.id) ?? 0 : 0;
        const status: "not_started" | "in_progress" | "complete" | "locked" =
          !session
            ? "not_started"
            : session.lockStatus === "locked"
              ? "locked"
              : marked >= totalEnrolled && totalEnrolled > 0
                ? "complete"
                : "in_progress";
        return {
          classId: r.class.id,
          className: r.class.name,
          sectionId: r.section.id,
          sectionName: r.section.name,
          sessionId: session?.id ?? null,
          totalEnrolled,
          marked,
          status,
        };
      });
    }),

  listSessions: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
        classId: z.string().min(1).optional(),
        sectionId: z.string().min(1).optional(),
        limit: z.number().int().min(1).max(200).default(100),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const conds = [eq(attendanceSessions.branchId, input.branchId)];
      if (input.classId) conds.push(eq(attendanceSessions.classId, input.classId));
      if (input.sectionId)
        conds.push(eq(attendanceSessions.sectionId, input.sectionId));
      if (input.fromDate)
        conds.push(gte(attendanceSessions.date, isoDate(input.fromDate)));
      if (input.toDate)
        conds.push(lte(attendanceSessions.date, isoDate(input.toDate)));

      const rows = await ctx.db
        .select({
          session: attendanceSessions,
          class: classes,
          section: sections,
          markedBy: { name: users.name, email: users.email },
        })
        .from(attendanceSessions)
        .leftJoin(classes, eq(classes.id, attendanceSessions.classId))
        .leftJoin(sections, eq(sections.id, attendanceSessions.sectionId))
        .leftJoin(users, eq(users.id, attendanceSessions.markedByUserId))
        .where(and(...conds))
        .orderBy(desc(attendanceSessions.date), asc(classes.name))
        .limit(input.limit);

      if (rows.length === 0) return [];

      const sessionIds = rows.map((r) => r.session.id);
      const counts = await ctx.db
        .select({
          sessionId: attendanceRecords.sessionId,
          marked: sql<string>`count(*) filter (where ${attendanceRecords.status} != 'not_marked')::int`.as(
            "marked",
          ),
          total: sql<string>`count(*)::int`.as("total"),
        })
        .from(attendanceRecords)
        .where(inArray(attendanceRecords.sessionId, sessionIds))
        .groupBy(attendanceRecords.sessionId);
      const countMap = new Map(
        counts.map((c) => [
          c.sessionId,
          { marked: Number(c.marked), total: Number(c.total) },
        ]),
      );

      return rows.map((r) => ({
        session: r.session,
        className: r.class?.name ?? "—",
        sectionName: r.section?.name ?? "—",
        markedByName: r.markedBy?.name ?? r.markedBy?.email ?? null,
        marked: countMap.get(r.session.id)?.marked ?? 0,
        total: countMap.get(r.session.id)?.total ?? 0,
      }));
    }),

  studentAttendanceSummary: tenantProcedure
    .input(
      z.object({
        studentId: z.string().min(1),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");

      // Tenant-scope check on the student.
      const [student] = await ctx.db
        .select({ id: students.id, branchId: students.branchId })
        .from(students)
        .innerJoin(branches, eq(branches.id, students.branchId))
        .where(
          and(
            eq(students.id, input.studentId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!student) throw new TRPCError({ code: "NOT_FOUND" });

      const conds = [eq(attendanceRecords.studentId, input.studentId)];
      if (input.fromDate || input.toDate) {
        // Filter via the joined session date
      }

      const rows = await ctx.db
        .select({
          status: attendanceRecords.status,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(attendanceRecords)
        .innerJoin(
          attendanceSessions,
          eq(attendanceSessions.id, attendanceRecords.sessionId),
        )
        .where(
          and(
            ...conds,
            input.fromDate
              ? gte(attendanceSessions.date, isoDate(input.fromDate))
              : undefined,
            input.toDate
              ? lte(attendanceSessions.date, isoDate(input.toDate))
              : undefined,
          )!,
        )
        .groupBy(attendanceRecords.status);

      let present = 0,
        absent = 0,
        late = 0,
        halfDay = 0,
        excused = 0,
        notMarked = 0;
      for (const r of rows) {
        const n = Number(r.n);
        if (r.status === "present") present = n;
        else if (r.status === "absent") absent = n;
        else if (r.status === "late") late = n;
        else if (r.status === "half_day") halfDay = n;
        else if (r.status === "excused") excused = n;
        else notMarked = n;
      }
      const totalDays = present + absent + late + halfDay + excused + notMarked;
      const counted = present + absent + late + halfDay + excused;
      // Late + half_day count as partial — treat them as 0.5 attended for
      // a softer percentage that matches Pakistani register conventions.
      const attended = present + late * 0.5 + halfDay * 0.5;
      const attendancePercentage =
        counted > 0 ? Math.round((attended / counted) * 1000) / 10 : 0;
      return {
        totalDays,
        present,
        absent,
        late,
        halfDay,
        excused,
        notMarked,
        attendancePercentage,
      };
    }),

  sectionAttendanceSummary: tenantProcedure
    .input(
      z.object({
        sectionId: z.string().min(1),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");

      const [section] = await ctx.db
        .select({ id: sections.id, branchId: classes.branchId })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!section) throw new TRPCError({ code: "NOT_FOUND" });

      const conds = [eq(attendanceSessions.sectionId, input.sectionId)];
      if (input.fromDate)
        conds.push(gte(attendanceSessions.date, isoDate(input.fromDate)));
      if (input.toDate)
        conds.push(lte(attendanceSessions.date, isoDate(input.toDate)));

      const dayRows = await ctx.db
        .select({
          date: attendanceSessions.date,
          present: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'present')::int`.as(
            "present",
          ),
          absent: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'absent')::int`.as(
            "absent",
          ),
          late: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'late')::int`.as(
            "late",
          ),
          halfDay: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'half_day')::int`.as(
            "halfDay",
          ),
          excused: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'excused')::int`.as(
            "excused",
          ),
          notMarked: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'not_marked')::int`.as(
            "notMarked",
          ),
          total: sql<string>`count(*)::int`.as("total"),
        })
        .from(attendanceSessions)
        .innerJoin(
          attendanceRecords,
          eq(attendanceRecords.sessionId, attendanceSessions.id),
        )
        .where(and(...conds))
        .groupBy(attendanceSessions.date)
        .orderBy(asc(attendanceSessions.date));

      let totalAttended = 0;
      let totalCounted = 0;
      const days = dayRows.map((d) => {
        const present = Number(d.present);
        const late = Number(d.late);
        const halfDay = Number(d.halfDay);
        const counted =
          present + late + halfDay + Number(d.absent) + Number(d.excused);
        const attended = present + late * 0.5 + halfDay * 0.5;
        totalAttended += attended;
        totalCounted += counted;
        return {
          date: d.date as unknown as string,
          present,
          absent: Number(d.absent),
          late,
          halfDay,
          excused: Number(d.excused),
          notMarked: Number(d.notMarked),
          total: Number(d.total),
          percentage:
            counted > 0
              ? Math.round((attended / counted) * 1000) / 10
              : 0,
        };
      });
      const sectionAverage =
        totalCounted > 0
          ? Math.round((totalAttended / totalCounted) * 1000) / 10
          : 0;
      return { days, sectionAverage };
    }),

  branchAttendanceToday: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        date: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const day = isoDate(input.date ?? new Date());

      const [yearRow] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.institutionId, ctx.currentInstitution.id),
            eq(academicYears.isActive, true),
          ),
        )
        .limit(1);

      const [enrolledRow] = await ctx.db
        .select({ n: sql<string>`count(*)::int` })
        .from(students)
        .where(
          and(
            eq(students.branchId, input.branchId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );

      const sectionsTotalConds = yearRow
        ? [
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, yearRow.id),
            eq(classes.isActive, true),
            eq(sections.isActive, true),
          ]
        : [eq(classes.branchId, input.branchId)];
      const [sectionsTotalRow] = await ctx.db
        .select({ n: sql<string>`count(*)::int` })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(and(...sectionsTotalConds));

      const sessionsToday = await ctx.db
        .select({
          id: attendanceSessions.id,
          sectionId: attendanceSessions.sectionId,
        })
        .from(attendanceSessions)
        .where(
          and(
            eq(attendanceSessions.branchId, input.branchId),
            eq(attendanceSessions.date, day),
          ),
        );

      const recordCounts = sessionsToday.length
        ? await ctx.db
            .select({
              status: attendanceRecords.status,
              n: sql<string>`count(*)::int`.as("n"),
            })
            .from(attendanceRecords)
            .where(
              inArray(
                attendanceRecords.sessionId,
                sessionsToday.map((s) => s.id),
              ),
            )
            .groupBy(attendanceRecords.status)
        : [];

      let totalMarked = 0;
      let totalPresent = 0;
      let totalAbsent = 0;
      for (const r of recordCounts) {
        const n = Number(r.n);
        if (r.status === "present") totalPresent += n;
        else if (r.status === "absent") totalAbsent += n;
        if (r.status !== "not_marked") totalMarked += n;
      }

      return {
        date: day,
        totalEnrolled: Number(enrolledRow?.n ?? 0),
        totalMarked,
        totalPresent,
        totalAbsent,
        sectionsCovered: sessionsToday.length,
        sectionsTotal: Number(sectionsTotalRow?.n ?? 0),
      };
    }),

  // Daily trend across a branch (or one class within it). Returns one
  // row per day with overall attendance %.
  branchDailyTrend: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1).optional(),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const conds = [eq(attendanceSessions.branchId, input.branchId)];
      if (input.classId)
        conds.push(eq(attendanceSessions.classId, input.classId));
      if (input.fromDate)
        conds.push(gte(attendanceSessions.date, isoDate(input.fromDate)));
      if (input.toDate)
        conds.push(lte(attendanceSessions.date, isoDate(input.toDate)));

      const rows = await ctx.db
        .select({
          date: attendanceSessions.date,
          present: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'present')::int`.as(
            "present",
          ),
          absent: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'absent')::int`.as(
            "absent",
          ),
          late: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'late')::int`.as(
            "late",
          ),
          halfDay: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'half_day')::int`.as(
            "halfDay",
          ),
          excused: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'excused')::int`.as(
            "excused",
          ),
          total: sql<string>`count(*)::int`.as("total"),
        })
        .from(attendanceSessions)
        .innerJoin(
          attendanceRecords,
          eq(attendanceRecords.sessionId, attendanceSessions.id),
        )
        .where(and(...conds))
        .groupBy(attendanceSessions.date)
        .orderBy(asc(attendanceSessions.date));

      return rows.map((d) => {
        const present = Number(d.present);
        const late = Number(d.late);
        const halfDay = Number(d.halfDay);
        const counted =
          present + late + halfDay + Number(d.absent) + Number(d.excused);
        const attended = present + late * 0.5 + halfDay * 0.5;
        return {
          date: d.date as unknown as string,
          percentage:
            counted > 0
              ? Math.round((attended / counted) * 1000) / 10
              : 0,
          present,
          absent: Number(d.absent),
          late,
          halfDay,
          excused: Number(d.excused),
          total: Number(d.total),
        };
      });
    }),

  // Per-section average for a branch over a window — drives the
  // section-bar chart in reports.
  branchSectionSummaries: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        classId: z.string().min(1).optional(),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const [yearRow] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.institutionId, ctx.currentInstitution.id),
            eq(academicYears.isActive, true),
          ),
        )
        .limit(1);
      if (!yearRow) return [];

      const sectionRows = await ctx.db
        .select({
          section: sections,
          class: classes,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, yearRow.id),
            input.classId ? eq(classes.id, input.classId) : undefined,
            eq(classes.isActive, true),
            eq(sections.isActive, true),
          )!,
        )
        .orderBy(asc(classes.level), asc(classes.name), asc(sections.name));
      if (sectionRows.length === 0) return [];

      const sectionIds = sectionRows.map((r) => r.section.id);

      const enrolled = await ctx.db
        .select({
          sectionId: students.currentSectionId,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(students)
        .where(
          and(
            inArray(students.currentSectionId, sectionIds),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .groupBy(students.currentSectionId);
      const enrolledMap = new Map<string, number>();
      for (const r of enrolled)
        if (r.sectionId) enrolledMap.set(r.sectionId, Number(r.n));

      const conds = [
        inArray(attendanceSessions.sectionId, sectionIds),
        input.fromDate
          ? gte(attendanceSessions.date, isoDate(input.fromDate))
          : undefined,
        input.toDate
          ? lte(attendanceSessions.date, isoDate(input.toDate))
          : undefined,
      ];

      const counts = await ctx.db
        .select({
          sectionId: attendanceSessions.sectionId,
          present: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'present')::int`.as(
            "present",
          ),
          absent: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'absent')::int`.as(
            "absent",
          ),
          late: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'late')::int`.as(
            "late",
          ),
          halfDay: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'half_day')::int`.as(
            "halfDay",
          ),
          excused: sql<string>`count(*) filter (where ${attendanceRecords.status} = 'excused')::int`.as(
            "excused",
          ),
          total: sql<string>`count(*)::int`.as("total"),
        })
        .from(attendanceSessions)
        .innerJoin(
          attendanceRecords,
          eq(attendanceRecords.sessionId, attendanceSessions.id),
        )
        .where(and(...conds.filter(Boolean))!)
        .groupBy(attendanceSessions.sectionId);
      const cMap = new Map(counts.map((c) => [c.sectionId, c]));

      return sectionRows.map((r) => {
        const c = cMap.get(r.section.id);
        const present = Number(c?.present ?? 0);
        const late = Number(c?.late ?? 0);
        const halfDay = Number(c?.halfDay ?? 0);
        const absent = Number(c?.absent ?? 0);
        const excused = Number(c?.excused ?? 0);
        const counted = present + late + halfDay + absent + excused;
        const attended = present + late * 0.5 + halfDay * 0.5;
        return {
          sectionId: r.section.id,
          sectionName: r.section.name,
          classId: r.class.id,
          className: r.class.name,
          enrolled: enrolledMap.get(r.section.id) ?? 0,
          percentage:
            counted > 0
              ? Math.round((attended / counted) * 1000) / 10
              : 0,
        };
      });
    }),

  // At-risk: students with attendance < threshold (default 80) over a
  // window. Joins the primary guardian for the "Notify guardian" button.
  atRiskStudents: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        threshold: z.number().min(0).max(100).default(80),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const studentRows = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          rollNumber: students.rollNumber,
          classId: students.currentClassId,
          sectionId: students.currentSectionId,
        })
        .from(students)
        .where(
          and(
            eq(students.branchId, input.branchId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        );
      if (studentRows.length === 0) return [];
      const studentIds = studentRows.map((s) => s.id);

      const dateConds = [
        input.fromDate
          ? gte(attendanceSessions.date, isoDate(input.fromDate))
          : undefined,
        input.toDate
          ? lte(attendanceSessions.date, isoDate(input.toDate))
          : undefined,
      ];

      const counts = await ctx.db
        .select({
          studentId: attendanceRecords.studentId,
          status: attendanceRecords.status,
          n: sql<string>`count(*)::int`.as("n"),
          lastAbsentDate: sql<
            string | null
          >`max(case when ${attendanceRecords.status} = 'absent' then ${attendanceSessions.date} end)`.as(
            "lastAbsentDate",
          ),
        })
        .from(attendanceRecords)
        .innerJoin(
          attendanceSessions,
          eq(attendanceSessions.id, attendanceRecords.sessionId),
        )
        .where(
          and(
            inArray(attendanceRecords.studentId, studentIds),
            ...dateConds.filter(Boolean),
          )!,
        )
        .groupBy(attendanceRecords.studentId, attendanceRecords.status);

      type Bucket = {
        present: number;
        absent: number;
        late: number;
        halfDay: number;
        excused: number;
        notMarked: number;
        lastAbsentDate: string | null;
      };
      const map = new Map<string, Bucket>();
      for (const r of counts) {
        const cur =
          map.get(r.studentId) ?? {
            present: 0,
            absent: 0,
            late: 0,
            halfDay: 0,
            excused: 0,
            notMarked: 0,
            lastAbsentDate: null as string | null,
          };
        const n = Number(r.n);
        if (r.status === "present") cur.present = n;
        else if (r.status === "absent") {
          cur.absent = n;
          if (r.lastAbsentDate) cur.lastAbsentDate = r.lastAbsentDate;
        } else if (r.status === "late") cur.late = n;
        else if (r.status === "half_day") cur.halfDay = n;
        else if (r.status === "excused") cur.excused = n;
        else cur.notMarked = n;
        map.set(r.studentId, cur);
      }

      const sectionIds = Array.from(
        new Set(studentRows.map((s) => s.sectionId).filter(Boolean) as string[]),
      );
      const classIds = Array.from(
        new Set(studentRows.map((s) => s.classId).filter(Boolean) as string[]),
      );
      const sectionRows = sectionIds.length
        ? await ctx.db
            .select()
            .from(sections)
            .where(inArray(sections.id, sectionIds))
        : [];
      const classRows = classIds.length
        ? await ctx.db
            .select()
            .from(classes)
            .where(inArray(classes.id, classIds))
        : [];
      const sectionMap = new Map(sectionRows.map((s) => [s.id, s.name]));
      const classMap = new Map(classRows.map((c) => [c.id, c.name]));

      const result = studentRows
        .map((s) => {
          const c = map.get(s.id);
          if (!c) {
            return {
              studentId: s.id,
              firstName: s.firstName,
              lastName: s.lastName,
              rollNumber: s.rollNumber,
              className: s.classId ? classMap.get(s.classId) ?? null : null,
              sectionName: s.sectionId ? sectionMap.get(s.sectionId) ?? null : null,
              percentage: 0,
              counted: 0,
              lastAbsentDate: null,
              guardianPhone: null as string | null,
            };
          }
          const counted =
            c.present + c.absent + c.late + c.halfDay + c.excused;
          const attended = c.present + c.late * 0.5 + c.halfDay * 0.5;
          const percentage =
            counted > 0
              ? Math.round((attended / counted) * 1000) / 10
              : 0;
          return {
            studentId: s.id,
            firstName: s.firstName,
            lastName: s.lastName,
            rollNumber: s.rollNumber,
            className: s.classId ? classMap.get(s.classId) ?? null : null,
            sectionName: s.sectionId ? sectionMap.get(s.sectionId) ?? null : null,
            percentage,
            counted,
            lastAbsentDate: c.lastAbsentDate,
            guardianPhone: null as string | null,
          };
        })
        .filter((r) => r.counted > 0 && r.percentage < input.threshold)
        .sort((a, b) => a.percentage - b.percentage);

      return result;
    }),

  // Section list for a branch — used by the reports tab's
  // section/class dropdowns and by the print register page.
  branchSectionsForReports: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const [yearRow] = await ctx.db
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.institutionId, ctx.currentInstitution.id),
            eq(academicYears.isActive, true),
          ),
        )
        .limit(1);
      if (!yearRow) return [];
      return ctx.db
        .select({
          sectionId: sections.id,
          sectionName: sections.name,
          classId: classes.id,
          className: classes.name,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .where(
          and(
            eq(classes.branchId, input.branchId),
            eq(classes.academicYearId, yearRow.id),
            eq(classes.isActive, true),
            eq(sections.isActive, true),
          ),
        )
        .orderBy(asc(classes.level), asc(classes.name), asc(sections.name));
    }),

  // Drives the print register: all session days within a window for a
  // section, plus per-day status by student. Heavy-ish but bounded by
  // section size × days, which is small.
  registerData: tenantProcedure
    .input(
      z.object({
        sectionId: z.string().min(1),
        fromDate: z.coerce.date(),
        toDate: z.coerce.date(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");

      const [section] = await ctx.db
        .select({
          section: sections,
          class: classes,
          branch: branches,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!section) throw new TRPCError({ code: "NOT_FOUND" });

      const studentRows = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          rollNumber: students.rollNumber,
        })
        .from(students)
        .where(
          and(
            eq(students.currentSectionId, input.sectionId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .orderBy(asc(students.rollNumber), asc(students.firstName));

      const sessionRows = await ctx.db
        .select({ id: attendanceSessions.id, date: attendanceSessions.date })
        .from(attendanceSessions)
        .where(
          and(
            eq(attendanceSessions.sectionId, input.sectionId),
            gte(attendanceSessions.date, isoDate(input.fromDate)),
            lte(attendanceSessions.date, isoDate(input.toDate)),
          ),
        )
        .orderBy(asc(attendanceSessions.date));

      const recordRows = sessionRows.length
        ? await ctx.db
            .select({
              sessionId: attendanceRecords.sessionId,
              studentId: attendanceRecords.studentId,
              status: attendanceRecords.status,
            })
            .from(attendanceRecords)
            .where(
              inArray(
                attendanceRecords.sessionId,
                sessionRows.map((s) => s.id),
              ),
            )
        : [];

      // Build a map: studentId -> date -> status code.
      const dateBySession = new Map(
        sessionRows.map((s) => [s.id, s.date as unknown as string]),
      );
      const grid = new Map<string, Record<string, string>>();
      for (const r of recordRows) {
        const date = dateBySession.get(r.sessionId);
        if (!date) continue;
        const cur = grid.get(r.studentId) ?? {};
        cur[date] = r.status;
        grid.set(r.studentId, cur);
      }

      return {
        branchName: section.branch.name,
        className: section.class.name,
        sectionName: section.section.name,
        dates: sessionRows.map(
          (s) => s.date as unknown as string,
        ),
        students: studentRows.map((s) => ({
          ...s,
          marks: grid.get(s.id) ?? {},
        })),
      };
    }),

  // Per-student summary list for a section in a date range — drives the
  // reports table.
  sectionStudentSummaries: tenantProcedure
    .input(
      z.object({
        sectionId: z.string().min(1),
        fromDate: z.coerce.date().optional(),
        toDate: z.coerce.date().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "view_attendance");

      const [section] = await ctx.db
        .select({
          section: sections,
          class: classes,
          branch: branches,
        })
        .from(sections)
        .innerJoin(classes, eq(classes.id, sections.classId))
        .innerJoin(branches, eq(branches.id, classes.branchId))
        .where(
          and(
            eq(sections.id, input.sectionId),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!section) throw new TRPCError({ code: "NOT_FOUND" });

      const studentRows = await ctx.db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          rollNumber: students.rollNumber,
          grNumber: students.grNumber,
        })
        .from(students)
        .where(
          and(
            eq(students.currentSectionId, input.sectionId),
            eq(students.admissionStatus, "enrolled"),
            isNull(students.deletedAt),
          ),
        )
        .orderBy(asc(students.rollNumber), asc(students.firstName));

      if (studentRows.length === 0) return [];

      const dateConds = [
        eq(attendanceSessions.sectionId, input.sectionId),
        input.fromDate
          ? gte(attendanceSessions.date, isoDate(input.fromDate))
          : undefined,
        input.toDate
          ? lte(attendanceSessions.date, isoDate(input.toDate))
          : undefined,
      ];

      const counts = await ctx.db
        .select({
          studentId: attendanceRecords.studentId,
          status: attendanceRecords.status,
          n: sql<string>`count(*)::int`.as("n"),
        })
        .from(attendanceRecords)
        .innerJoin(
          attendanceSessions,
          eq(attendanceSessions.id, attendanceRecords.sessionId),
        )
        .where(
          and(
            inArray(
              attendanceRecords.studentId,
              studentRows.map((s) => s.id),
            ),
            ...dateConds.filter(Boolean),
          )!,
        )
        .groupBy(attendanceRecords.studentId, attendanceRecords.status);

      type Counts = {
        present: number;
        absent: number;
        late: number;
        halfDay: number;
        excused: number;
        notMarked: number;
      };
      const map = new Map<string, Counts>();
      for (const r of counts) {
        const cur =
          map.get(r.studentId) ?? {
            present: 0,
            absent: 0,
            late: 0,
            halfDay: 0,
            excused: 0,
            notMarked: 0,
          };
        const n = Number(r.n);
        if (r.status === "present") cur.present = n;
        else if (r.status === "absent") cur.absent = n;
        else if (r.status === "late") cur.late = n;
        else if (r.status === "half_day") cur.halfDay = n;
        else if (r.status === "excused") cur.excused = n;
        else cur.notMarked = n;
        map.set(r.studentId, cur);
      }

      return studentRows.map((s) => {
        const c = map.get(s.id) ?? {
          present: 0,
          absent: 0,
          late: 0,
          halfDay: 0,
          excused: 0,
          notMarked: 0,
        };
        const counted =
          c.present + c.absent + c.late + c.halfDay + c.excused;
        const attended = c.present + c.late * 0.5 + c.halfDay * 0.5;
        const percentage =
          counted > 0 ? Math.round((attended / counted) * 1000) / 10 : 0;
        return {
          studentId: s.id,
          firstName: s.firstName,
          lastName: s.lastName,
          rollNumber: s.rollNumber,
          grNumber: s.grNumber,
          totalDays: counted + c.notMarked,
          ...c,
          percentage,
        };
      });
    }),
  // Devices — biometric / RFID / QR scanners that post to the public
  // /api/attendance/scan endpoint. Permission: manage_branches (this is
  // a branch-settings-level surface).
  listDevices: tenantProcedure
    .input(z.object({ branchId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );
      const rows = await ctx.db
        .select({
          id: attendanceDevices.id,
          branchId: attendanceDevices.branchId,
          name: attendanceDevices.name,
          deviceType: attendanceDevices.deviceType,
          deviceIdentifier: attendanceDevices.deviceIdentifier,
          isActive: attendanceDevices.isActive,
          lastSyncedAt: attendanceDevices.lastSyncedAt,
          createdAt: attendanceDevices.createdAt,
        })
        .from(attendanceDevices)
        .where(eq(attendanceDevices.branchId, input.branchId))
        .orderBy(asc(attendanceDevices.name));
      return rows;
    }),

  createDevice: tenantProcedure
    .input(
      z.object({
        branchId: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        deviceType: z.enum(["biometric", "rfid", "qr_scanner"]),
        deviceIdentifier: z.string().trim().max(120).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      await ensureBranchInTenant(
        ctx.db,
        ctx.currentInstitution.id,
        input.branchId,
      );

      const plainKey = generateApiKey();
      const hashed = hashApiKey(plainKey);

      const [created] = await ctx.db
        .insert(attendanceDevices)
        .values({
          branchId: input.branchId,
          name: input.name,
          deviceType: input.deviceType,
          deviceIdentifier: input.deviceIdentifier ?? null,
          apiKey: hashed,
        })
        .returning();
      if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

      await logAction({
        ctx,
        action: "attendance.device_added",
        entityType: "attendance_device",
        entityId: created.id,
        entityLabel: created.name,
        branchId: input.branchId,
        details: { deviceType: input.deviceType },
      });

      // Return the plain key exactly once — UI will warn the operator
      // to copy it now.
      return { device: created, apiKey: plainKey };
    }),

  updateDevice: tenantProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80).optional(),
        deviceIdentifier: z.string().trim().max(120).nullable().optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const [device] = await ctx.db
        .select({
          device: attendanceDevices,
          branch: branches,
        })
        .from(attendanceDevices)
        .innerJoin(branches, eq(branches.id, attendanceDevices.branchId))
        .where(
          and(
            eq(attendanceDevices.id, input.id),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!device) throw new TRPCError({ code: "NOT_FOUND" });

      const [updated] = await ctx.db
        .update(attendanceDevices)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.deviceIdentifier !== undefined
            ? { deviceIdentifier: input.deviceIdentifier }
            : {}),
          ...(input.isActive !== undefined
            ? { isActive: input.isActive }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(attendanceDevices.id, input.id))
        .returning();
      return updated;
    }),

  regenerateDeviceApiKey: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const [device] = await ctx.db
        .select({ device: attendanceDevices, branch: branches })
        .from(attendanceDevices)
        .innerJoin(branches, eq(branches.id, attendanceDevices.branchId))
        .where(
          and(
            eq(attendanceDevices.id, input.id),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!device) throw new TRPCError({ code: "NOT_FOUND" });

      const plain = generateApiKey();
      const hashed = hashApiKey(plain);
      await ctx.db
        .update(attendanceDevices)
        .set({ apiKey: hashed, updatedAt: new Date() })
        .where(eq(attendanceDevices.id, input.id));
      return { apiKey: plain };
    }),

  deleteDevice: tenantProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      requirePermission(ctx.currentMembership.role as Role, "manage_branches");
      const [device] = await ctx.db
        .select({ device: attendanceDevices, branch: branches })
        .from(attendanceDevices)
        .innerJoin(branches, eq(branches.id, attendanceDevices.branchId))
        .where(
          and(
            eq(attendanceDevices.id, input.id),
            eq(branches.institutionId, ctx.currentInstitution.id),
          ),
        )
        .limit(1);
      if (!device) throw new TRPCError({ code: "NOT_FOUND" });
      await ctx.db
        .delete(attendanceDevices)
        .where(eq(attendanceDevices.id, input.id));
      return { ok: true };
    }),
});

// Re-export the status enum so the UI can iterate the same canonical
// list without re-declaring it.
export const ATTENDANCE_STATUSES = STATUS_VALUES;
// Suppress unused-import lint when tree-shaken in dev.
void attendanceStatusEnum;
void between;
void statusEnum;
