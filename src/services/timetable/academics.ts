import type { Department, User } from "../../types";

// Stored profiles may contain a course's full display name or its short code.
export function courseMatches(user: User, course: string, department?: Department) {
  if (!user.course || !course) return false;
  if (user.course === course || user.course.endsWith("(" + course + ")")) return true;
  return department?.code === user.departmentCode &&
    department.courses.some(c =>
      (c.code === user.course || c.name === user.course) &&
      (c.code === course || c.name === course));
}
