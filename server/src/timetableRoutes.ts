import { randomUUID } from "node:crypto";
import { HttpError, type AuthedResponse, type createApp } from "./app";
import type { AIProvider } from "./ai/provider";
import {
  diffTimetables,
  extractSlots,
  matchFaculty,
  scheduleIssues,
  normaliseName,
} from "./ai/timetable";
import { courseMatches } from "../../src/services/timetable/academics";
import * as schema from "./schemas";
import type {
  FacultyClassAssignment,
  Department,
  Timetable,
  TimetableImport,
  User,
} from "../../src/types";

export function mountTimetables(
  server: ReturnType<typeof createApp>,
  provider: AIProvider | null,
) {
  const { app, store } = server;
  const fail = (status: number, message: string): never => {
    throw new HttpError(status, message);
  };
  const adminOnly = (user: User) => {
    if (user.role !== "DEPARTMENT_ADMIN" && user.role !== "COLLEGE_ADMIN")
      fail(403, "Not authorised");
  };
  const scopeDepartment = (user: User, requested?: string) => {
    if (user.role === "DEPARTMENT_ADMIN") {
      if (requested && requested !== user.departmentCode)
        fail(403, "Not authorised for this department");
      return user.departmentCode;
    }
    return requested ?? fail(400, "departmentCode is required");
  };
  const tableId = (dept: string, course: string, semester: number, section?: string) =>
    `${dept}-${course}-${semester}${section ? "-"+section : ""}`;
  const notify = (userId: string, title: string, message: string) =>
    store.put("notifications", {
      id: randomUUID(),
      userId,
      title,
      message,
      type: "NOTICE" as const,
      linkTarget: { tab: "timetable" },
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  // Only approved accounts may receive class assignments.
  const activeFaculty = (dept: string) =>
    store
      .all<User>("users")
      .filter(
        (u) =>
          u.departmentCode === dept &&
          u.role === "FACULTY" &&
          store.account(u.id)?.account_status === "ACTIVE",
      );

  app.get("/api/timetables", (_req, res: AuthedResponse) => {
    const user = res.locals.user;
    const rows = store.all<Timetable>("timetables");
    if (user.role === "COLLEGE_ADMIN") return res.json(rows);
    const department = store.departmentFor(user);
    const inDept = rows.filter((t) => t.departmentCode === user.departmentCode);
    if (user.role === "DEPARTMENT_ADMIN") return res.json(inDept);
    if (user.role === "FACULTY")
      return res.json(
        inDept.filter((t) =>
          user.assignedClasses?.some(
            (c) => c.course === t.course && c.semester === t.semester && c.section === t.section,
          ),
        ),
      );
    res.json(
      inDept.filter(
        (t) => courseMatches(user, t.course, department) && user.semester === t.semester && user.section === t.section,
      ),
    );
  });

  app.get("/api/timetables/imports", (_req, res: AuthedResponse) => {
    const user = res.locals.user;
    adminOnly(user);
    const rows = store.all<TimetableImport>("timetable_imports");
    res.json(
      user.role === "COLLEGE_ADMIN"
        ? rows
        : rows.filter((i) => i.departmentCode === user.departmentCode),
    );
  });

  app.post("/api/timetables/imports", async (req, res: AuthedResponse) => {
    const user = res.locals.user;
    adminOnly(user);
    const body = schema.timetableImportSchema.parse(req.body);
    const departmentCode = scopeDepartment(user, body.departmentCode);
    const dept = store.all<Department>("departments").find(d => d.code === departmentCode);
    const course = dept?.courses.find(c => c.code === body.course || c.name === body.course);
    if (!course || body.semester > course.totalSemesters)
      return fail(400, "Choose a valid course and semester for this department.");
    body.course = course.code;
    const { slots, errors } = await extractSlots(provider, body.rawText);
    if (!slots.length)
      return res.status(422).json({ error: "No valid timetable rows", errors });
    const current = store.get<Timetable>(
      "timetables",
      tableId(departmentCode, body.course, body.semester, body.section),
    );
    const { matched, unmatched, ambiguous } = matchFaculty(
      slots.map((s) => s.facultyName),
      activeFaculty(departmentCode),
    );
    const record: TimetableImport = {
      id: randomUUID(),
      departmentCode,
      course: body.course,
      semester: body.semester,
      section: body.section,
      rawText: body.rawText,
      extracted: slots,
      errors: [...errors, ...scheduleIssues(slots)],
      diff: diffTimetables(current?.slots ?? [], slots),
      unmatchedFaculty: unmatched,
      ambiguousFaculty: ambiguous,
      facultyMap: matched,
      baseVersion: current?.version ?? 0,
      status: "PENDING_REVIEW",
      createdBy: user.id,
      createdAt: new Date().toISOString(),
    };
    res.status(201).json(store.put("timetable_imports", record));
  });

  app.post(
    "/api/timetables/imports/:id/approval",
    (req, res: AuthedResponse) => {
      const user = res.locals.user;
      adminOnly(user);
      const id = schema.idSchema.parse(req.params.id);
      const { decision } = schema.timetableDecisionSchema.parse(req.body);
      const imp =
        store.get<TimetableImport>("timetable_imports", id) ??
        fail(404, "Import not found");
      scopeDepartment(user, imp.departmentCode);
      if (imp.status !== "PENDING_REVIEW")
        fail(409, "Import has already been reviewed");
      if (decision === "REJECT") {
        return res.json(
          store.put("timetable_imports", {
            ...imp,
            status: "REJECTED" as const,
            reviewedBy: user.id,
          }),
        );
      }
      if (imp.errors.length || scheduleIssues(imp.extracted).length)
        fail(422, "Correct the highlighted timetable rows and analyse again.");
      const current = store.get<Timetable>(
        "timetables",
        tableId(imp.departmentCode, imp.course, imp.semester, imp.section),
      );
      if ((current?.version ?? 0) !== imp.baseVersion)
        fail(
          409,
          "The timetable changed after this import was analysed. Analyse it again.",
        );
      const {added, removed, changed} = imp.diff;
      if (!added.length && !removed.length && !changed.length)
        fail(409, "This timetable is already current.");
      store.db.transaction(() => apply(imp, user, current))();
      res.json(store.get<TimetableImport>("timetable_imports", id));
    },
  );

  function apply(
    imp: TimetableImport,
    reviewer: User,
    old: Timetable | undefined,
  ) {
    const { departmentCode: dept, course, semester } = imp;
    store.put<Timetable>("timetables", {
      id: tableId(dept, course, semester, imp.section),
      section: imp.section,
      departmentCode: dept,
      course,
      semester,
      slots: imp.extracted,
      version: (old?.version ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    });
    const people = store
      .all<User>("users")
      .filter((u) => u.departmentCode === dept);
    const sameClass = (c: FacultyClassAssignment) =>
      c.course === course && c.semester === semester && c.section === imp.section;
    const signature = (list: FacultyClassAssignment[]) =>
      list
        .map((c) => [c.subjectCode, c.subjectName, c.room].join("\u0000"))
        .sort()
        .join("|");
    // Faculty named in any added, removed or changed slot are affected even if
    // their set of subjects is unchanged (for example a class moved to another day).
    const touched = new Set(
      [
        ...imp.diff.added,
        ...imp.diff.removed,
        ...imp.diff.changed.flatMap((c) => [c.before, c.after]),
      ].map((s) => normaliseName(s.facultyName)),
    );
    for (const person of people.filter((u) => u.role === "FACULTY")) {
      // Use the matches resolved when the import was analysed, not a fresh lookup.
      const mine = imp.extracted.filter(
        (s) => imp.facultyMap[s.facultyName] === person.id,
      );
      const previous = person.assignedClasses ?? [];
      const before = previous.filter(sameClass);
      const after: FacultyClassAssignment[] = [];
      for (const slot of mine) {
        if (after.some((c) => c.subjectCode === slot.subjectCode)) continue;
        const prior = before.find((c) => c.subjectCode === slot.subjectCode);
        after.push({
          id: prior?.id ?? `${course}-${semester}-${imp.section ?? ""}-${slot.subjectCode}`,
          course,
          semester,
          section: imp.section,
          subjectCode: slot.subjectCode,
          subjectName: slot.subjectName,
          room: slot.room,
          studentCount: prior?.studentCount ?? 0,
        });
      }
      const changed = signature(before) !== signature(after);
      if (changed)
        store.put("users", {
          ...person,
          assignedClasses: [...previous.filter((c) => !sameClass(c)), ...after],
        });
      if (changed || touched.has(normaliseName(person.name)))
        notify(
          person.id,
          "Timetable updated",
          `Your ${course} semester ${semester} classes changed.`,
        );
    }
    const department = store.all<Department>("departments").find(d => d.code === dept);
    for (const student of people.filter(
      (u) =>
        u.role === "STUDENT" &&
        courseMatches(u, course, department) &&
        u.semester === semester && u.section === imp.section,
    ))
      notify(
        student.id,
        "Timetable updated",
        `The ${course} semester ${semester} timetable has changed.`,
      );
    store.put("timetable_imports", {
      ...imp,
      status: "APPLIED" as const,
      reviewedBy: reviewer.id,
    });
  }
}
