import { AlertTriangle, CheckCircle2, FileUp, XCircle } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useApp } from "../../context/AppState";
import { useAuth } from "../../context/AuthState";
import { api } from "../../services/api";
import type { TimetableImport, TimetableSlot } from "../../types";

const courseValue = (name: string) => name.match(/\(([^)]+)\)/)?.[1] ?? name;
const when = (s: TimetableSlot) => `${s.day} ${s.startTime}-${s.endTime}`;
const describe = (s: TimetableSlot) =>
  `${when(s)} · ${s.subjectCode} ${s.subjectName} · ${s.facultyName} · ${s.room}`;

export const TimetableImportPanel: React.FC = () => {
  const { currentUser, mode } = useAuth();
  const { departments, showToast } = useApp();
  const deptCode = currentUser?.departmentCode;
  const courses = (
    departments.find((d) => d.code === deptCode)?.courses ?? []
  ).map((c) => courseValue(c.name));
  const [course, setCourse] = useState("");
  const [semester, setSemester] = useState(1);
  const [rawText, setRawText] = useState("");
  const [review, setReview] = useState<TimetableImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lineErrors, setLineErrors] = useState<
    { line: number; message: string }[]
  >([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (mode === "demo") return;
    let active = true;
    api<TimetableImport[]>("/timetables/imports")
      .then((rows) => {
        const pending = rows.find((r) => r.status === "PENDING_REVIEW");
        if (active && pending) setReview(pending);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mode]);

  if (mode === "demo")
    return (
      <div className="bg-white rounded-3xl p-6 border border-slate-200 text-sm text-slate-600">
        Timetable import needs the server. Sign in to the live app to analyse
        and approve a timetable.
      </div>
    );

  async function analyse() {
    setBusy(true);
    setError("");
    setLineErrors([]);
    setNote("");
    try {
      const result = await api<TimetableImport>("/timetables/imports", "POST", {
        course: course || courses[0] || "BCA",
        semester,
        rawText,
      });
      setReview(result);
    } catch (e) {
      setReview(null);
      setError(e instanceof Error ? e.message : "Import failed");
      setLineErrors(
        (e as { details?: { errors?: { line: number; message: string }[] } })
          .details?.errors ?? [],
      );
    } finally {
      setBusy(false);
    }
  }

  async function decide(decision: "APPROVE" | "REJECT") {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      await api(`/timetables/imports/${review.id}/approval`, "POST", {
        decision,
      });
      setReview(null);
      setRawText("");
      const text =
        decision === "APPROVE"
          ? "Timetable approved. Faculty class assignments and notifications were updated."
          : "Import rejected. Nothing was changed.";
      setNote(text);
      showToast(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Decision failed");
    } finally {
      setBusy(false);
    }
  }

  const readFile = (file?: File) => {
    if (!file) return;
    void file.text().then(setRawText);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Timetable import</h3>
        <p className="text-xs text-slate-500">
          Paste one class per line:{" "}
          <code>Day | HH:MM-HH:MM | CODE | Subject | Faculty | Room</code>. The
          import replaces the whole timetable for the chosen course and
          semester. Nothing changes until you approve.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-slate-700">
            Course
            <select
              className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-sm"
              value={course || courses[0] || ""}
              onChange={(e) => setCourse(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Semester
            <input
              type="number"
              min={1}
              max={12}
              className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-sm"
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value))}
            />
          </label>
        </div>
        <label className="block text-xs font-semibold text-slate-700">
          Timetable text
          <textarea
            className="mt-1 w-full rounded-xl border border-slate-300 p-2 font-mono text-xs"
            rows={6}
            maxLength={8000}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || !rawText.trim()}
            onClick={() => void analyse()}
            className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            Analyse
          </button>
          <label className="flex items-center gap-1 text-xs text-slate-600 cursor-pointer">
            <FileUp className="w-4 h-4" />
            <span>Load .txt file</span>
            <input
              type="file"
              accept=".txt,text/plain"
              className="sr-only"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {error}
          </p>
        )}
        {lineErrors.length > 0 && (
          <ul className="rounded-xl bg-red-50 p-3 text-xs text-red-800">
            {lineErrors.map((e) => (
              <li key={`${e.line}-${e.message}`}>
                Line {e.line}: {e.message}
              </li>
            ))}
          </ul>
        )}
        {note && (
          <p className="text-xs font-semibold text-emerald-700">{note}</p>
        )}
      </div>

      {review && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Review changes · {review.course} semester {review.semester}
          </h3>
          {review.unmatchedFaculty.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                No faculty account matches: {review.unmatchedFaculty.join(", ")}
                . Their classes are kept in the timetable but no faculty
                assignment is created.
              </span>
            </p>
          )}
          {review.ambiguousFaculty.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                More than one faculty account has the name:{" "}
                {review.ambiguousFaculty.join(", ")}. Nobody was assigned these
                classes. Make the names unique and analyse again.
              </span>
            </p>
          )}
          {review.errors.length > 0 && (
            <ul className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              {review.errors.map((e) => (
                <li key={`${e.line}-${e.message}`}>
                  Line {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
          <ul className="space-y-1 text-xs">
            {review.diff.added.map((s) => (
              <li
                key={`a-${s.id}`}
                className="rounded-lg bg-emerald-50 p-2 text-emerald-800"
              >
                Added · {describe(s)}
              </li>
            ))}
            {review.diff.removed.map((s) => (
              <li
                key={`r-${s.id}`}
                className="rounded-lg bg-red-50 p-2 text-red-800"
              >
                Removed · {describe(s)}
              </li>
            ))}
            {review.diff.changed.map((c) => (
              <li
                key={`c-${c.after.id}`}
                className="rounded-lg bg-amber-50 p-2 text-amber-800"
              >
                Changed · {describe(c.before)} → {describe(c.after)}
              </li>
            ))}
            {!review.diff.added.length &&
              !review.diff.removed.length &&
              !review.diff.changed.length && (
                <li className="p-2 text-slate-500">
                  No differences from the current timetable.
                </li>
              )}
          </ul>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide("APPROVE")}
              className="flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide("REJECT")}
              className="flex items-center gap-1 px-4 py-2 rounded-xl bg-slate-200 text-slate-800 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
