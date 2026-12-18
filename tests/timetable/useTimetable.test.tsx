// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { DEPARTMENT_TIMETABLES } from "../../src/data/timetableData";
import type { TimetableSlot } from "../../src/types";

const auth = {
  mode: "online" as "online" | "demo",
  currentUser: { id: "u1", departmentCode: "CCET" },
};
vi.mock("../../src/context/AuthState", () => ({ useAuth: () => auth }));
const api = vi.fn();
vi.mock("../../src/services/api", () => ({ api: (...a: unknown[]) => api(...a) }));

import { useTimetable, slotsToWeek } from "../../src/hooks/useTimetable";

const slot = (over: Partial<TimetableSlot>): TimetableSlot => ({
  id: "x",
  day: "Monday",
  startTime: "09:30",
  endTime: "10:30",
  subjectCode: "BCA-501",
  subjectName: "Web",
  facultyName: "Dr. A",
  room: "R-1",
  type: "Lecture",
  ...over,
});

beforeEach(() => {
  api.mockReset();
  auth.mode = "online";
});

describe("slotsToWeek", () => {
  it("groups by day, Monday first, sorted by start, with a 12-hour label", () => {
    const week = slotsToWeek([
      slot({ id: "b", day: "Tuesday", startTime: "13:00", endTime: "14:30" }),
      slot({ id: "c", day: "Monday", startTime: "11:00", endTime: "12:00" }),
      slot({ id: "a", day: "Monday", startTime: "09:30", endTime: "10:30" }),
    ]);
    expect(week.map((d) => d.day)).toEqual(["Monday", "Tuesday"]);
    expect(week[0].classes.map((c) => c.id)).toEqual(["a", "c"]);
    expect(week[0].classes[0].timeDisplay).toBe("09:30 AM - 10:30 AM");
    expect(week[1].classes[0].timeDisplay).toBe("01:00 PM - 02:30 PM");
    expect(week[0].classes[0].building).toBe("");
  });
});

describe("useTimetable", () => {
  it("online mode loads the week from the API", async () => {
    api.mockResolvedValue([{ slots: [slot({ id: "a" })] }]);
    const { result } = renderHook(() => useTimetable());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api).toHaveBeenCalledWith("/timetables");
    expect(result.current.source).toBe("server");
    expect(result.current.week[0].classes[0].id).toBe("a");
  });

  it("demo mode returns the static department week without calling the API", async () => {
    auth.mode = "demo";
    const { result } = renderHook(() => useTimetable());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api).not.toHaveBeenCalled();
    expect(result.current.source).toBe("demo");
    expect(result.current.week).toBe(DEPARTMENT_TIMETABLES.CCET);
  });

  it("an API failure gives an empty week and does not throw", async () => {
    api.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useTimetable());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.week).toEqual([]);
  });
});
