// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { TimetableImport, TimetableSlot } from "../../src/types";

const showToast = vi.fn();
vi.mock("../../src/context/AppState", () => ({
  useApp: () => ({
    showToast,
    departments: [
      {
        code: "CCET",
        courses: [{ code: "BCA", totalSemesters: 6, name: "Bachelor of Computer Applications (BCA)" }],
      },
    ],
  }),
}));
const auth = {
  mode: "online",
  currentUser: { departmentCode: "CCET", role: "DEPARTMENT_ADMIN" },
};
vi.mock("../../src/context/AuthState", () => ({ useAuth: () => auth }));
const api = vi.fn();
vi.mock("../../src/services/api", () => ({
  api: (...a: unknown[]) => api(...a),
}));

import { TimetableImportPanel } from "../../src/components/admin/TimetableImportPanel";

const slot = (over: Partial<TimetableSlot>): TimetableSlot => ({
  id: "mon-09:30",
  day: "Monday",
  startTime: "09:30",
  endTime: "10:30",
  subjectCode: "BCA-503",
  subjectName: "Computer Networks",
  facultyName: "Dr. Pradeep Kumar",
  room: "B-205",
  type: "Lecture",
  ...over,
});
const imp: TimetableImport = {
  id: "imp1",
  departmentCode: "CCET",
  course: "BCA",
  semester: 5,
  rawText: "x",
  extracted: [slot({})],
  errors: [{ line: 3, message: 'Unknown day "Funday"' }],
  diff: {
    added: [slot({ id: "a", subjectCode: "BCA-ADDED" })],
    removed: [slot({ id: "r", subjectCode: "BCA-REMOVED" })],
    changed: [
      {
        before: slot({ id: "c", subjectCode: "BCA-CHG", room: "OLD-ROOM" }),
        after: slot({ id: "c", subjectCode: "BCA-CHG", room: "NEW-ROOM" }),
      },
    ],
    facultyAdded: [],
    facultyRemoved: [],
  },
  unmatchedFaculty: ["Guest Visitor"],
  ambiguousFaculty: [],
  facultyMap: {},
  baseVersion: 1,
  status: "PENDING_REVIEW",
  createdBy: "u1",
  createdAt: "2026-11-23T00:00:00Z",
};

beforeEach(() => {
  api.mockReset();
  showToast.mockReset();
  auth.mode = "online";
  api.mockImplementation(async (path: string, method?: string) => {
    if (path === "/timetables/imports" && !method) return [];
    if (path === "/timetables/imports" && method === "POST") return imp;
    return { ...imp, status: "APPLIED" };
  });
});
afterEach(cleanup);

function analyse() {
  render(<TimetableImportPanel />);
  fireEvent.change(screen.getByLabelText(/semester/i), {
    target: { value: "5" },
  });
  fireEvent.change(screen.getByLabelText(/timetable text/i), {
    target: {
      value:
        "Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | B-205",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: /analyse/i }));
}

describe("TimetableImportPanel", () => {
  it("posts the course, semester and text, then shows the diff and warnings", async () => {
    analyse();
    expect(api).toHaveBeenCalledWith("/timetables/imports", "POST", {
      course: "BCA",
      semester: 5,
      rawText: expect.stringContaining("BCA-503"),
    }, 40000);
    expect(await screen.findByText(/BCA-ADDED/)).toBeTruthy();
    expect(screen.getByText(/BCA-REMOVED/)).toBeTruthy();
    expect(screen.getByText(/NEW-ROOM/)).toBeTruthy();
    expect(screen.getByText(/Guest Visitor/)).toBeTruthy();
    expect(screen.getByText(/Funday/)).toBeTruthy();
  });

  it("approving posts the APPROVE decision and clears the review", async () => {
    api.mockImplementation(async (_path, method) => method ? {...imp, errors: []} : []);
    analyse();
    await screen.findByText(/BCA-ADDED/);
    fireEvent.click(screen.getByRole("button", { name: /approve/i }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/timetables/imports/imp1/approval",
        "POST",
        { decision: "APPROVE" },
      ),
    );
    await waitFor(() => expect(screen.queryByText(/BCA-ADDED/)).toBeNull());
  });

  it("blocks incomplete approval and invalidates the preview on correction", async () => {
    analyse();
    await screen.findByText(/BCA-ADDED/);
    expect((screen.getByRole("button", {name: "Approve"}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/timetable text/i), {target:{value:"corrected"}});
    expect(screen.queryByText(/BCA-ADDED/)).toBeNull();
  });

  it("rejecting posts the REJECT decision", async () => {
    analyse();
    await screen.findByText(/BCA-ADDED/);
    fireEvent.click(screen.getByRole("button", { name: /reject/i }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/timetables/imports/imp1/approval",
        "POST",
        { decision: "REJECT" },
      ),
    );
  });

  it("shows the server error and no diff when the import fails", async () => {
    api.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST") throw new Error("No valid timetable rows");
      return [];
    });
    analyse();
    expect(await screen.findByText(/No valid timetable rows/)).toBeTruthy();
    expect(screen.queryByText(/BCA-ADDED/)).toBeNull();
  });

  it("reviews and saves the example on this device only after approval", async () => {
    auth.mode = "demo";
    localStorage.clear();
    render(<TimetableImportPanel />);
    fireEvent.click(screen.getByText("Use example text"));
    fireEvent.click(screen.getByText("Analyse"));
    expect(await screen.findByText(/Matched faculty/)).toBeTruthy();
    expect(localStorage.getItem("ips_schedules_v1")).toBeNull();
    fireEvent.click(screen.getByText("Approve"));
    expect(await screen.findByText(/Saved on this device/)).toBeTruthy();
    expect(localStorage.getItem("ips_schedules_v1")).toContain("BCA-503");
    expect(api).not.toHaveBeenCalled();
  });
});

describe("TimetableImportPanel 422 details", () => {
  it("shows the per-line errors the server returned", async () => {
    api.mockImplementation(async (_path: string, method?: string) => {
      if (method === "POST")
        throw Object.assign(new Error("No valid timetable rows"), {
          details: { errors: [{ line: 2, message: 'Unknown day "Funday"' }] },
        });
      return [];
    });
    analyse();
    expect(await screen.findByText(/Line 2/)).toBeTruthy();
    expect(screen.getByText(/Funday/)).toBeTruthy();
  });
});
