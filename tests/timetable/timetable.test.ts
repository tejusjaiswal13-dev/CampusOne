import { describe, it, expect } from "vitest";
import {
  parseTimetableText,
  normaliseName,
  matchFaculty,
  diffTimetables,
} from "../../server/src/ai/timetable";
import type { TimetableSlot, User } from "../../src/types";

const row = "Mon | 09:30-10:30 | BCA-501 | Web Engg | Dr. Rahul Verma | R-12";

const slot = (over: Partial<TimetableSlot> = {}): TimetableSlot => ({
  id: "mon-09:30",
  day: "Monday",
  startTime: "09:30",
  endTime: "10:30",
  subjectCode: "BCA-501",
  subjectName: "Web Engg",
  facultyName: "Dr. Rahul Verma",
  room: "R-12",
  type: "Lecture",
  ...over,
});

const person = (name: string, role: User["role"]): User =>
  ({ id: `id-${name}`, name, role }) as User;

describe("parseTimetableText", () => {
  it("parses valid pipe rows", () => {
    const r = parseTimetableText(row);
    expect(r.errors).toEqual([]);
    expect(r.slots).toHaveLength(1);
    expect(r.slots[0]).toMatchObject({
      id: "mon-09:30",
      day: "Monday",
      startTime: "09:30",
      endTime: "10:30",
      subjectCode: "BCA-501",
      subjectName: "Web Engg",
      facultyName: "Dr. Rahul Verma",
      room: "R-12",
      type: "Lecture",
    });
  });

  it("reads an optional seventh column as the class type", () => {
    const r = parseTimetableText(`${row} | Practical Lab`);
    expect(r.slots[0].type).toBe("Practical Lab");
  });

  it("skips bad rows and reports 1-based line numbers", () => {
    const text = [
      row,
      "Funday | 09:30-10:30 | X-1 | S | F | R",
      "Tue | 25:00-26:00 | X-2 | S | F | R",
      "Wed | 10:30-09:30 | X-3 | S | F | R",
    ].join("\n");
    const r = parseTimetableText(text);
    expect(r.slots).toHaveLength(1);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4]);
  });

  it("rejects a duplicate day and start time", () => {
    const r = parseTimetableText(
      `${row}\nMonday | 09:30-10:00 | BCA-502 | DBMS | Dr. A | R-1`,
    );
    expect(r.slots).toHaveLength(1);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].message).toMatch(/duplicate/i);
  });

  it("ignores comments and blank lines but keeps line numbers", () => {
    const r = parseTimetableText(`# header\n\n${row}\nbad row`);
    expect(r.slots).toHaveLength(1);
    expect(r.errors).toEqual([
      { line: 4, message: expect.stringMatching(/columns/i) },
    ]);
  });
});

describe("faculty matching", () => {
  it("normaliseName strips titles, punctuation and case", () => {
    expect(normaliseName("Dr.  Rahul  VERMA")).toBe("rahul verma");
    expect(normaliseName("Prof. R. S. Yadav")).toBe("r s yadav");
  });

  it("matches faculty users only and flags the rest", () => {
    const users = [
      person("Pradeep Kumar", "FACULTY"),
      person("Guest Faculty Person", "STUDENT"),
      person("Guest Faculty", "STUDENT"),
    ];
    const r = matchFaculty(["Dr. Pradeep Kumar", "Guest Faculty"], users);
    expect(r.matched).toEqual({ "Dr. Pradeep Kumar": "id-Pradeep Kumar" });
    expect(r.unmatched).toEqual(["Guest Faculty"]);
  });
});

describe("diffTimetables", () => {
  it("reports added slots", () => {
    const d = diffTimetables(
      [],
      [slot({ id: "tue-10:00", day: "Tuesday", startTime: "10:00" })],
    );
    expect(d.added).toHaveLength(1);
    expect(d.removed).toEqual([]);
    expect(d.changed).toEqual([]);
  });

  it("reports removed slots", () => {
    const d = diffTimetables([slot()], []);
    expect(d.removed).toHaveLength(1);
    expect(d.added).toEqual([]);
  });

  it("reports a room change as changed", () => {
    const d = diffTimetables([slot()], [slot({ room: "R-99" })]);
    expect(d.changed).toHaveLength(1);
    expect(d.changed[0].before.room).toBe("R-12");
    expect(d.changed[0].after.room).toBe("R-99");
    expect(d.added).toEqual([]);
  });

  it("reports faculty reassignment and who joined or left", () => {
    const d = diffTimetables(
      [slot()],
      [slot({ facultyName: "Dr. Pradeep Kumar" })],
    );
    expect(d.changed).toHaveLength(1);
    expect(d.facultyAdded).toEqual(["Dr. Pradeep Kumar"]);
    expect(d.facultyRemoved).toEqual(["Dr. Rahul Verma"]);
  });

  it("reports no changes for identical timetables", () => {
    const d = diffTimetables([slot()], [slot()]);
    expect(d).toEqual({
      added: [],
      removed: [],
      changed: [],
      facultyAdded: [],
      facultyRemoved: [],
    });
  });
});

describe("matchFaculty ambiguity", () => {
  it("reports a name shared by two faculty as ambiguous and assigns nobody", () => {
    const users = [
      person("Pradeep Kumar", "FACULTY"),
      { ...person("Dr. Pradeep Kumar", "FACULTY"), id: "id-other" },
    ];
    const r = matchFaculty(["Dr. Pradeep Kumar"], users);
    expect(r.matched).toEqual({});
    expect(r.unmatched).toEqual([]);
    expect(r.ambiguous).toEqual(["Dr. Pradeep Kumar"]);
  });
});
