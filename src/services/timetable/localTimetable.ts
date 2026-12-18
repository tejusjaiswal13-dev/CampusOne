import type { TimetableImport, User } from "../../types";
import { courseMatches } from "./academics";
import { StorageService, type LocalSchedule } from "../storageService";
import { diffTimetables, matchFaculty, parseTimetableText, scheduleIssues } from "./timetableCore";

type Group = Pick<TimetableImport, "departmentCode" | "course" | "semester" | "section">;

function belongs(user: User, group: Group) {
  return user.role === "STUDENT" && user.departmentCode === group.departmentCode &&
    user.semester === group.semester && (user.section ?? "") === (group.section ?? "") &&
    courseMatches(user, group.course, StorageService.getDepartmentByCode(group.departmentCode));
}

export function localSlots(user: User) {
  const rows = StorageService.getSchedules().filter(row => row.departmentCode === user.departmentCode);
  if (user.role === "STUDENT") return rows.find(row => belongs(user, row))?.slots;
  if (user.role === "FACULTY" && rows.length)
    return rows.flatMap(row => row.slots.filter(slot => slot.facultyId === user.id));
}

export function previewLocal(admin: User, group: Group, rawText: string): TimetableImport {
  const { departmentCode, course, semester, section } = group;
  if (admin.role !== "COLLEGE_ADMIN" && !(admin.role === "DEPARTMENT_ADMIN" && admin.departmentCode === departmentCode))
    throw new Error("Select your department as an administrator.");
  const program = StorageService.getDepartmentByCode(departmentCode)?.courses.find(c => c.code === course);
  if (!program || !Number.isInteger(semester) || semester < 1 || semester > program.totalSemesters ||
      (section && !/^[A-Z0-9-]{1,10}$/.test(section))) throw new Error("Check course, semester and section.");
  if (!rawText.trim() || rawText.length > 8000) throw new Error("Enter up to 8,000 characters.");
  const id = JSON.stringify([departmentCode, course, semester, section || ""]);
  const rows = StorageService.getSchedules();
  const previous = rows.find(row => row.id === id);
  const { slots, errors } = parseTimetableText(rawText);
  if (!slots.length && !errors.length) throw new Error("Enter at least one class.");
  const users = StorageService.getUsers().filter(u => u.departmentCode === departmentCode && (!u.accountStatus || u.accountStatus === "ACTIVE"));
  const { matched, unmatched, ambiguous } = matchFaculty(slots.map(s => s.facultyName), users);
  errors.push(...scheduleIssues(slots));
  const extracted = slots.map((slot, index) => {
    const facultyId = matched[slot.facultyName];
    const clash = rows.find(row => row.id !== id && row.slots.some(other =>
      other.day === slot.day && other.startTime < slot.endTime && slot.startTime < other.endTime &&
      ((facultyId && facultyId === other.facultyId) ||
        (row.departmentCode === departmentCode && other.room.toLowerCase() === slot.room.toLowerCase()))));
    if (clash) errors.push({line: index + 1, message: "Faculty or room already booked for " + clash.course + " semester " + clash.semester + " " + (clash.section ?? "")});
    return { ...slot, facultyId };
  });
  return { departmentCode, course, semester, section, id, rawText, extracted, errors,
    diff: diffTimetables(previous?.slots ?? [], extracted), facultyMap: matched,
    unmatchedFaculty: unmatched, ambiguousFaculty: ambiguous, baseVersion: previous?.version ?? 0,
    status: "PENDING_REVIEW", createdBy: admin.id, createdAt: new Date().toISOString() };
}

export function approveLocal(admin: User, review: TimetableImport) {
  const next = previewLocal(admin, review, review.rawText);
  const { id, departmentCode, course, semester, section, extracted, diff } = next;
  if (next.errors.length || next.unmatchedFaculty.length || next.ambiguousFaculty.length ||
      next.baseVersion !== review.baseVersion || JSON.stringify(extracted) !== JSON.stringify(review.extracted) ||
      !(diff.added.length || diff.changed.length || diff.removed.length))
    throw new Error("Check the timetable and analyse again.");
  const studentCount = StorageService.getUsers().filter(u => belongs(u, next)).length;
  const allocations: LocalSchedule["allocations"] = {};
  for (const s of extracted) {
    const list = allocations[s.facultyId!] ??= [];
    if (!list.some(c => c.subjectCode === s.subjectCode))
      list.push({ id: id + ":" + s.subjectCode, course, semester, section, studentCount,
        subjectCode: s.subjectCode, subjectName: s.subjectName, room: s.room });
  }
  StorageService.saveSchedules([...StorageService.getSchedules().filter(row => row.id !== id),
    { id, departmentCode, course, semester, section, slots: extracted, allocations,
      version: next.baseVersion + 1, updatedAt: new Date().toISOString() }]);
}
