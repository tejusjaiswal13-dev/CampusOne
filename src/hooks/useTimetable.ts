import { localSlots } from "../services/timetable/localTimetable";
import { useMemo, useEffect, useState, useCallback } from "react";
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
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const [loaded, setLoaded] = useState<{
    week: DaySchedule[];
    done: boolean;
    failed?: boolean;
  }>({ week: [], done: false });
  useEffect(() => {
    if (mode === "demo") return;
    let active = true;
    let busy = false;
    const refresh = () => {
      if (busy) return;
      busy = true;
      void api<Timetable[]>("/timetables")
      .then((rows) => {
        if (active)
          setLoaded({
            week: slotsToWeek(rows.flatMap((r) => r.slots)),
            done: true,
          });
      })
      .catch(() => {
        if (active) setLoaded(previous => ({ ...previous, done: true, failed: true }));
      }).finally(() => { busy = false; });
    };
    const visible = () => { if (!document.hidden) refresh(); };
    refresh();
    const timer = window.setInterval(visible, 15000);
    window.addEventListener("online", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("online", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [mode, currentUser?.id, attempt]);
  const localWeek = useMemo(() => {
    const slots = mode === "demo" && currentUser ? localSlots(currentUser) : undefined;
    return slots ? slotsToWeek(slots) : DEPARTMENT_TIMETABLES[dept] ?? EMPTY_WEEK;
  }, [currentUser, mode, dept]);
  if (mode === "demo")
    return {
      week: localWeek,
      loading: false,
      source: "demo", failed: false, retry,
    } as const;
  return {
    week: loaded.week,
    loading: !loaded.done,
    source: "server", failed: !!loaded.failed, retry,
  } as const;
}
