import { beforeEach, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import { fixture } from "../helpers";
import { mountTimetables } from "../../server/src/timetableRoutes";
import type {
  InAppNotification,
  Timetable,
  TimetableImport,
  User,
} from "../../src/types";

let f: ReturnType<typeof fixture>;
let app: ReturnType<ReturnType<typeof fixture>["server"]["finish"]>;
beforeEach(() => {
  f = fixture();
  mountTimetables(f.server, null);
  app = f.server.finish();
});
afterEach(() => f.store.db.close());

const text = [
  "Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | Room B-205",
  "Tue | 10:30-11:30 | BCA-504 | Software Engineering | Guest Visitor | Hall 1",
].join("\n");
const body = { course: "BCA", semester: 5, rawText: text };

const importAs = (u: User, over: object = {}) =>
  request(app)
    .post("/api/timetables/imports")
    .auth(f.token(u), { type: "bearer" })
    .send({ ...body, ...over });
const decide = (u: User, id: string, decision: string) =>
  request(app)
    .post(`/api/timetables/imports/${id}/approval`)
    .auth(f.token(u), { type: "bearer" })
    .send({ decision });
const getTimetable = (u: User) =>
  request(app).get("/api/timetables").auth(f.token(u), { type: "bearer" });
const facultyNow = () =>
  f.store.get<User>("users", f.faculty.id)!.assignedClasses ?? [];
const cftAdmin = () => {
  const u = {
    ...f.hod,
    id: "hod-cft",
    email: "hod.cft@example.test",
    departmentCode: "CFT",
  } as User;
  f.store.put("users", u);
  f.store.db
    .prepare("INSERT INTO accounts VALUES(?,?,?)")
    .run(u.id, "x", "ACTIVE");
  return u;
};
const classNotice = (subjectCode: string, course = "BCA", semester = 5) =>
  request(app)
    .post("/api/class_notices")
    .auth(f.token(f.faculty), { type: "bearer" })
    .send({
      course,
      semester,
      subjectCode,
      subjectName: "Any subject",
      title: "Class update",
      message: "Please read this class update.",
      noticeType: "GENERAL_CLASS_UPDATE",
    });

describe("timetable import permissions", () => {
  it("student cannot import (403)", async () => {
    await importAs(f.student).expect(403);
  });
  it("faculty cannot import (403)", async () => {
    await importAs(f.faculty).expect(403);
  });
  it("admin of another department cannot import or approve (403)", async () => {
    const other = cftAdmin();
    await importAs(other, { departmentCode: "CCET" }).expect(403);
    const created = await importAs(f.hod).expect(201);
    await decide(other, created.body.id, "APPROVE").expect(403);
  });
  it("college admin must name a department", async () => {
    await importAs(f.admin).expect(400);
    await importAs(f.admin, { departmentCode: "CCET" }).expect(201);
  });
});

describe("timetable import", () => {
  it("stores PENDING_REVIEW with diff and unmatched faculty, changing nothing", async () => {
    const before = await getTimetable(f.student).expect(200);
    const classesBefore = JSON.stringify(facultyNow());
    const r = await importAs(f.hod).expect(201);
    const imp = r.body as TimetableImport;
    expect(imp.status).toBe("PENDING_REVIEW");
    expect(imp.extracted).toHaveLength(2);
    expect(imp.diff.added.length + imp.diff.changed.length).toBeGreaterThan(0);
    expect(imp.diff.removed.length).toBeGreaterThan(0);
    expect(imp.unmatchedFaculty).toEqual(["Guest Visitor"]);
    const after = await getTimetable(f.student).expect(200);
    expect(after.body).toEqual(before.body);
    expect(JSON.stringify(facultyNow())).toBe(classesBefore);
  });
  it("returns 422 and stores nothing when no row is valid", async () => {
    await importAs(f.hod, { rawText: "garbage line" }).expect(422);
    expect(f.store.all("timetable_imports")).toHaveLength(0);
  });
  it("rejects text over 8000 characters (400)", async () => {
    await importAs(f.hod, { rawText: "x".repeat(8001) }).expect(400);
  });
  it("never creates users for unmatched faculty", async () => {
    const count = f.store.all("users").length;
    const r = await importAs(f.hod).expect(201);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    expect(f.store.all("users")).toHaveLength(count);
  });
});

describe("timetable approval", () => {
  it("applies the timetable, rebuilds assignedClasses and notifies", async () => {
    const r = await importAs(f.hod).expect(201);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);

    const tt = (await getTimetable(f.student).expect(200)).body as Timetable[];
    expect(tt).toHaveLength(1);
    expect(tt[0].version).toBe(2);
    expect(tt[0].slots).toHaveLength(2);

    const codes = facultyNow().map((c) => c.subjectCode);
    expect(codes).toContain("BCA-503");
    expect(codes).not.toContain("BCA-502");
    await classNotice("BCA-503").expect(201);
    await classNotice("BCA-502").expect(403);

    const notes = f.store.all<InAppNotification>("notifications");
    expect(
      notes.some(
        (n) => n.userId === f.faculty.id && /timetable/i.test(n.title),
      ),
    ).toBe(true);
    expect(
      notes.some(
        (n) => n.userId === f.student.id && /timetable/i.test(n.title),
      ),
    ).toBe(true);
    expect(
      f.store.get<TimetableImport>("timetable_imports", r.body.id)!.status,
    ).toBe("APPLIED");
  });
  it("approving twice returns 409 and does not duplicate assignments", async () => {
    const r = await importAs(f.hod).expect(201);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    const count = facultyNow().length;
    await decide(f.hod, r.body.id, "APPROVE").expect(409);
    expect(facultyNow()).toHaveLength(count);
  });
  it("keeps the faculty's other-semester assignments", async () => {
    const r = await importAs(f.hod).expect(201);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    expect(
      facultyNow().some(
        (c) => c.subjectCode === "MCA-301" && c.course === "MCA",
      ),
    ).toBe(true);
    await classNotice("MCA-301", "MCA", 3).expect(201);
  });
  it("reject leaves everything unchanged and marks REJECTED", async () => {
    const before = (await getTimetable(f.student).expect(200)).body;
    const classes = JSON.stringify(facultyNow());
    const r = await importAs(f.hod).expect(201);
    await decide(f.hod, r.body.id, "REJECT").expect(200);
    expect((await getTimetable(f.student).expect(200)).body).toEqual(before);
    expect(JSON.stringify(facultyNow())).toBe(classes);
    expect(
      f.store.get<TimetableImport>("timetable_imports", r.body.id)!.status,
    ).toBe("REJECTED");
  });
  it("lists imports for admins only", async () => {
    await importAs(f.hod).expect(201);
    const ok = await request(app)
      .get("/api/timetables/imports")
      .auth(f.token(f.hod), { type: "bearer" })
      .expect(200);
    expect(ok.body).toHaveLength(1);
    await request(app)
      .get("/api/timetables/imports")
      .auth(f.token(f.student), { type: "bearer" })
      .expect(403);
  });
});

describe("upgrading an existing database", () => {
  it("seeds timetables when users exist but the timetables table is empty", () => {
    const users = f.store.all("users").length;
    f.store.db.prepare("DELETE FROM timetables").run();
    expect(f.store.all("timetables")).toHaveLength(0);
    f.store.seedDatabase("CampusOne-Demo-2026!");
    expect(f.store.all("timetables").length).toBeGreaterThan(0);
    expect(f.store.all("users")).toHaveLength(users);
  });
  it("does not overwrite timetables that already exist", () => {
    const before = f.store.all<Timetable>("timetables");
    f.store.seedDatabase("CampusOne-Demo-2026!");
    expect(f.store.all<Timetable>("timetables")).toEqual(before);
  });
});

describe("review fixes", () => {
  const addFaculty = (name: string, status: "ACTIVE" | "PENDING") => {
    const id = `fac-${name.replace(/\W+/g, "-")}-${status}`;
    const u = {
      ...f.faculty,
      id,
      name,
      email: `${id}@example.test`,
      assignedClasses: undefined,
    } as User;
    f.store.put("users", u);
    f.store.db
      .prepare("INSERT INTO accounts VALUES(?,?,?)")
      .run(id, "x", status);
    return u;
  };
  const row = (day: string, start: string, end: string, room = "R-1") =>
    `${day} | ${start}-${end} | BCA-502 | DBMS | Dr. Pradeep Kumar | ${room}`;
  const facultyNotes = () =>
    f.store
      .all<InAppNotification>("notifications")
      .filter((n) => n.userId === f.faculty.id).length;

  it("never matches a PENDING account with the same name", async () => {
    const impostor = addFaculty("Dr. Pradeep Kumar", "PENDING");
    const r = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30"),
    }).expect(201);
    expect(r.body.unmatchedFaculty).toEqual([]);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    expect(facultyNow().some((c) => c.subjectCode === "BCA-502")).toBe(true);
    expect(
      f.store.get<User>("users", impostor.id)!.assignedClasses ?? [],
    ).toEqual([]);
  });

  it("flags two active faculty with the same name as ambiguous and assigns neither", async () => {
    const twin = addFaculty("Pradeep Kumar", "ACTIVE");
    const r = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30"),
    }).expect(201);
    expect(r.body.ambiguousFaculty).toEqual(["Dr. Pradeep Kumar"]);
    expect(r.body.unmatchedFaculty).toEqual([]);
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    expect(
      facultyNow().some(
        (c) => c.course === "BCA" && c.subjectCode === "BCA-502",
      ),
    ).toBe(false);
    expect(f.store.get<User>("users", twin.id)!.assignedClasses ?? []).toEqual(
      [],
    );
  });

  it("applies the faculty matched at analysis, not a re-match at approval", async () => {
    const r = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30"),
    }).expect(201);
    addFaculty("Dr. Pradeep Kumar", "ACTIVE");
    await decide(f.hod, r.body.id, "APPROVE").expect(200);
    expect(facultyNow().some((c) => c.subjectCode === "BCA-502")).toBe(true);
  });

  it("refuses an older import once the timetable has changed since analysis (409)", async () => {
    const a = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30"),
    }).expect(201);
    const b = await importAs(f.hod, {
      rawText: row("Tue", "09:30", "10:30"),
    }).expect(201);
    await decide(f.hod, b.body.id, "APPROVE").expect(200);
    await decide(f.hod, a.body.id, "APPROVE").expect(409);
    const tt = (await getTimetable(f.student).expect(200)).body as Timetable[];
    expect(tt[0].slots[0].day).toBe("Tuesday");
  });

  it("notifies the faculty member when a class moves to another time", async () => {
    const a = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30"),
    }).expect(201);
    await decide(f.hod, a.body.id, "APPROVE").expect(200);
    const before = facultyNotes();
    const b = await importAs(f.hod, {
      rawText: row("Fri", "15:30", "16:30"),
    }).expect(201);
    await decide(f.hod, b.body.id, "APPROVE").expect(200);
    expect(facultyNotes()).toBe(before + 1);
  });

  it("updates the assigned room when only the room changes", async () => {
    const a = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30", "R-1"),
    }).expect(201);
    await decide(f.hod, a.body.id, "APPROVE").expect(200);
    const b = await importAs(f.hod, {
      rawText: row("Mon", "09:30", "10:30", "R-9"),
    }).expect(201);
    await decide(f.hod, b.body.id, "APPROVE").expect(200);
    expect(facultyNow().find((c) => c.subjectCode === "BCA-502")!.room).toBe(
      "R-9",
    );
  });
});

describe("schedule integrity", () => {
  it("refuses out-of-department courses and invalid semesters", async () => {
    await importAs(f.hod, {course:"B.Sc FT"}).expect(400);
    await importAs(f.hod, {semester:7}).expect(400);
  });
  it.each(["Mon | 10:00-11:30 | BCA-506 | Networks | A | R", "invalid", "Fri | 08:00-09:00 | BCA-700 | [?] | B | R"])
    ("prevents timetable replacement with a faulty row %s", async row => {
      const before = (await getTimetable(f.student)).body;
      const proposal = await importAs(f.hod, {rawText:text+"\n"+row}).expect(201);
      expect(proposal.body.errors.length).toBeGreaterThan(0);
      await decide(f.hod, proposal.body.id, "APPROVE").expect(422);
      expect((await getTimetable(f.student)).body).toEqual(before);
      await decide(f.hod, proposal.body.id, "REJECT").expect(200);
    });
  it("rejects repeated identical content without notifying twice", async () => {
    const first = await importAs(f.hod).expect(201);
    await decide(f.hod,first.body.id,"APPROVE").expect(200);
    const count=f.store.all("notifications").length;
    const second=await importAs(f.hod).expect(201);
    await decide(f.hod,second.body.id,"APPROVE").expect(409);
    expect(f.store.all("notifications")).toHaveLength(count);
  });
});
