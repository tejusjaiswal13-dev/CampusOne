// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { StorageService as db } from "../../src/services/storageService";
import { approveLocal, localSlots, previewLocal } from "../../src/services/timetable/localTimetable";

const group = { departmentCode:"CCET", course:"BCA", semester:5 };
const hod = db.getUserById("user-hod-1")!;
const student = db.getUserById("user-student-1")!;
const faculty = () => db.getUserById("user-faculty-1")!;
const row = "Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | Room 205";
beforeEach(() => db.resetToDefaults());

it("isolates sections and assigns only on confirmation", () => {
  const review = previewLocal(hod, group, row);
  expect(localSlots(student)).toBeUndefined();
  approveLocal(hod, review);
  expect(localSlots(student)?.[0].room).toBe("Room 205");
  expect(localSlots({...student, section:"B"})).toBeUndefined();
  expect(localSlots({...student, semester:3})).toBeUndefined();
  expect(localSlots(faculty())).toEqual(localSlots(student));
  expect(faculty().assignedClasses?.find(c => c.subjectCode === "BCA-503")?.studentCount).toBe(1);
  expect(faculty().assignedClasses?.some(c => c.course === "MCA")).toBe(true);
  expect(() => approveLocal(hod, review)).toThrow();
  expect(() => approveLocal(hod, previewLocal(hod,group,row))).toThrow();
  approveLocal(hod, previewLocal(hod,group,row.replace("205","206")));
  expect(localSlots(student)?.[0].room).toBe("Room 206");
  expect(db.getSchedules()).toHaveLength(1);
  expect(previewLocal(hod,{...group,section:"B"},row).errors).toHaveLength(1);
});

it("blocks unauthorized previews, invalid rows, overlaps and uncertain faculty", () => {
  expect(() => previewLocal(student,group,row)).toThrow();
  expect(() => previewLocal({...hod,departmentCode:"CFT"},group,row)).toThrow();
  expect(() => previewLocal(hod,{...group,semester:7},row)).toThrow();
  for (const input of ["missing",row+"\n"+row,row+"\n"+row.replace("09:30","10:00"),row.replace("Kumar","Unknown"),row.replace("205","[?]")]) {
    expect(() => approveLocal(hod,previewLocal(hod,group,input))).toThrow();
  }
  expect(db.getSchedules()).toEqual([]);
});
