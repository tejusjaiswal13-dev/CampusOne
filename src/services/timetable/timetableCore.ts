import type {
  TimetableDay,
  TimetableDiff,
  TimetableSlot,
  User,
} from "../../types";

export interface ParseResult {
  slots: TimetableSlot[];
  errors: { line: number; message: string }[];
}

const DAYS: TimetableDay[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const TYPES: TimetableSlot["type"][] = [
  "Lecture",
  "Practical Lab",
  "Tutorial",
  "Seminar",
  "Workshop",
];

export const resolveDay = (value: string): TimetableDay | undefined => {
  const v = value.trim().toLowerCase();
  if (v.length < 3) return undefined;
  return DAYS.find((d) => d.toLowerCase().startsWith(v));
};

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
export const normaliseTime = (value: string): string | undefined => {
  const m = TIME.exec(value.trim());
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : undefined;
};

export const slotId = (day: TimetableDay, startTime: string) =>
  `${day.slice(0, 3).toLowerCase()}-${startTime}`;

export function parseTimetableText(raw: string): ParseResult {
  const slots: TimetableSlot[] = [];
  const errors: ParseResult["errors"] = [];
  const seen = new Set<string>();
  raw.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const cols = trimmed.split("|").map((c) => c.trim());
    if (cols.length < 6 || cols.length > 7) {
      errors.push({
        line,
        message:
          "Expected 6 columns and an optional class type: Day | HH:MM-HH:MM | CODE | Subject | Faculty | Room",
      });
      return;
    }
    const [
      dayText,
      timeText,
      subjectCode,
      subjectName,
      facultyName,
      room,
      typeText,
    ] = cols;
    const day = resolveDay(dayText);
    if (!day) {
      errors.push({ line, message: `Unknown day "${dayText}"` });
      return;
    }
    const [startRaw, endRaw] = timeText.split("-");
    const startTime = normaliseTime(startRaw ?? "");
    const endTime = normaliseTime(endRaw ?? "");
    if (timeText.split("-").length !== 2 || !startTime || !endTime || endTime <= startTime) {
      errors.push({ line, message: `Invalid time range "${timeText}"` });
      return;
    }
    if (!subjectCode || !subjectName || !facultyName || !room) {
      errors.push({
        line,
        message: "Subject code, name, faculty and room are required",
      });
      return;
    }
    const type = typeText
      ? TYPES.find((t) => t.toLowerCase() === typeText.toLowerCase())
      : "Lecture";
    if (!type) {
      errors.push({ line, message: `Unknown class type "${typeText}"` });
      return;
    }
    const id = slotId(day, startTime);
    if (seen.has(id)) {
      errors.push({
        line,
        message: `Duplicate slot for ${day} at ${startTime}`,
      });
      return;
    }
    seen.add(id);
    slots.push({
      id,
      day,
      startTime,
      endTime,
      subjectCode,
      subjectName,
      facultyName,
      room,
      type,
    });
  });
  return { slots, errors };
}

export const normaliseName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(dr|prof|er|mr|mrs|ms)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

export function matchFaculty(names: string[], users: User[]) {
  const faculty = users.filter((u) => u.role === "FACULTY");
  const matched: Record<string, string> = {};
  const unmatched: string[] = [];
  const ambiguous: string[] = [];
  for (const name of new Set(names)) {
    const key = normaliseName(name);
    const hits = key
      ? faculty.filter((u) => normaliseName(u.name) === key)
      : [];
    if (hits.length === 1) matched[name] = hits[0].id;
    else if (hits.length > 1) ambiguous.push(name);
    else unmatched.push(name);
  }
  return { matched, unmatched, ambiguous };
}

const comparable = (s: TimetableSlot) =>
  [
    s.subjectCode,
    s.subjectName,
    normaliseName(s.facultyName),
    s.room,
    s.endTime,
    s.type,
  ].join("\u0000");

export function diffTimetables(
  current: TimetableSlot[],
  next: TimetableSlot[],
): TimetableDiff {
  const key = (s: TimetableSlot) => `${s.day}|${s.startTime}`;
  const before = new Map(current.map((s) => [key(s), s]));
  const after = new Map(next.map((s) => [key(s), s]));
  const added = next.filter((s) => !before.has(key(s)));
  const removed = current.filter((s) => !after.has(key(s)));
  const changed = next
    .filter(
      (s) =>
        before.has(key(s)) && comparable(before.get(key(s))!) !== comparable(s),
    )
    .map((s) => ({ before: before.get(key(s))!, after: s }));
  const names = (slots: TimetableSlot[]) =>
    new Map(slots.map((s) => [normaliseName(s.facultyName), s.facultyName]));
  const oldNames = names(current);
  const newNames = names(next);
  return {
    added,
    removed,
    changed,
    facultyAdded: [...newNames]
      .filter(([k]) => !oldNames.has(k))
      .map(([, v]) => v),
    facultyRemoved: [...oldNames]
      .filter(([k]) => !newNames.has(k))
      .map(([, v]) => v),
  };
}

export function scheduleIssues(slots: TimetableSlot[]) {
  const issues: ParseResult["errors"] = [];
  slots.forEach((slot, index) => {
    if ([slot.subjectName, slot.subjectCode, slot.room, slot.facultyName].some(v => v.includes("[?]")))
      issues.push({line: index + 1, message: "Correct unreadable fields before approval."});
    const conflict = slots.slice(0, index).find(other => other.day === slot.day &&
      slot.startTime < other.endTime && other.startTime < slot.endTime);
    if (conflict) issues.push({line: index + 1, message:
      slot.day + " " + slot.subjectCode + " overlaps " + conflict.subjectCode + " at " + conflict.startTime});
  });
  return issues;
}
