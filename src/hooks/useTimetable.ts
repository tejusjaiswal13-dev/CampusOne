import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthState";
import {
  DEPARTMENT_TIMETABLES,
  type ClassScheduleItem,
  type DaySchedule,
} from "../data/timetableData";
import { api } from "../services/api";
import type { Timetable, TimetableSlot } from "../types";

// Stable reference so effects depending on the week do not re-run every render.
const EMPTY_WEEK: DaySchedule[] = [];
const DAY_ORDER: DaySchedule["day"][] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const label = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${suffix}`;
};

export function slotsToWeek(slots: TimetableSlot[]): DaySchedule[] {
  return DAY_ORDER.flatMap((day) => {
    const classes: ClassScheduleItem[] = slots
      .filter((s) => s.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => ({
        ...s,
        building: s.building ?? "",
        timeDisplay: `${label(s.startTime)} - ${label(s.endTime)}`,
      }));
    return classes.length ? [{ day, classes }] : [];
  });
}

/** The current user's timetable: from the API online, from sample data in demo mode. */
export function useTimetable() {
  const { mode, currentUser } = useAuth();
  const dept = currentUser?.departmentCode ?? "CCET";
  const [loaded, setLoaded] = useState<{
    week: DaySchedule[];
    done: boolean;
  }>({ week: [], done: false });
  useEffect(() => {
    if (mode === "demo") return;
    let active = true;
    api<Timetable[]>("/timetables")
      .then((rows) => {
        if (active)
          setLoaded({
            week: slotsToWeek(rows.flatMap((r) => r.slots)),
            done: true,
          });
      })
      .catch(() => {
        if (active) setLoaded({ week: [], done: true });
      });
    return () => {
      active = false;
    };
  }, [mode, currentUser?.id]);
  if (mode === "demo")
    return {
      week: DEPARTMENT_TIMETABLES[dept] ?? EMPTY_WEEK,
      loading: false,
      source: "demo",
    } as const;
  return {
    week: loaded.week,
    loading: !loaded.done,
    source: "server",
  } as const;
}
