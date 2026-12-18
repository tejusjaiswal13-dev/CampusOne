import { AlertTriangle, CheckCircle2, FileUp, XCircle } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../../context/AppState";
import { useAuth } from "../../context/AuthState";
import { approveLocal, previewLocal } from "../../services/timetable/localTimetable";
import { api } from "../../services/api";
import type { TimetableImport, TimetableSlot } from "../../types";

const when = (s: TimetableSlot) => `${s.day} ${s.startTime}-${s.endTime}`;
const describe = (s: TimetableSlot) =>
  `${when(s)} · ${s.subjectCode} ${s.subjectName} · ${s.facultyName} · ${s.room}`;

export const TimetableImportPanel: React.FC = () => {
  const { currentUser, mode } = useAuth();
  const { departments, showToast } = useApp();
  const [selectedDept,setSelectedDept] = useState("");
  const deptCode = selectedDept || departments.find(d => d.code === currentUser?.departmentCode)?.code || departments[0]?.code;
  const courses = (
    departments.find((d) => d.code === deptCode)?.courses ?? []
  );
  const [course, setCourse] = useState("");
  const activeCourse = courses.find(c => c.code === course) ?? courses[0];
  const code = activeCourse?.code;
  const edited = useRef(false);
  const [section,setSection] = useState("");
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
        if (active && pending && !edited.current) {
          setSelectedDept(pending.departmentCode);
          setCourse(pending.course);
          setSection(pending.section ?? "");
          setSemester(pending.semester);
          setRawText(pending.rawText);
          setReview(pending);
        }
      })
      .catch(() => { if (active && !edited.current) setError("Pending reviews could not be loaded. Reopen the panel to retry."); });
    return () => {
      active = false;
    };
  }, [mode]);

  const local = mode === "demo";
  const [progress, setProgress] = useState("");
  const sample = "Mon | 09:30-10:30 | BCA-503 | Computer Networks | Dr. Pradeep Kumar | Room 205\nTue | 11:00-12:00 | BCA-502 | Database Systems | Dr. Pradeep Kumar | Lab 2";
  async function analyse() {
    if (!code || semester < 1 || semester > (activeCourse?.totalSemesters ?? 12)) {
      setError("Choose a valid course and semester."); return;
    }
    edited.current = true;
    setBusy(true);
    setError("");
    setLineErrors([]);
    setNote("");
    try {
      const result = local ? previewLocal(currentUser!, {
        departmentCode: deptCode, course: code, semester, section: section || undefined,
      }, rawText) : await api<TimetableImport>("/timetables/imports", "POST", {
        ...(currentUser?.role === "COLLEGE_ADMIN" ? {departmentCode:deptCode} : {}),
        course: code,
        semester,
        ...(section ? {section} : {}),
        rawText,
      }, 40000);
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
      if (local) {
        if (decision === "APPROVE") approveLocal(currentUser!, review);
      } else await api(`/timetables/imports/${review.id}/approval`, "POST", {
        decision,
      });
      setReview(null);
      setRawText("");
      const text =
        decision === "APPROVE"
          ? local ? "Saved on this device. Switch to Student or Faculty to see the timetable." : "Timetable approved. Faculty class assignments and notifications were updated."
          : "Import rejected. Nothing was changed.";
      setNote(text);
      showToast(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Decision failed");
    } finally {
      setBusy(false);
    }
  }

  const readFile = async (file?: File) => {
    if (!file) return;
    edited.current = true;
    setLineErrors([]);
    setError(""); setNote(""); setReview(null); setBusy(true);
    try {
      if (file.size > 2000000) throw new Error("Choose a file under 2 MB.");
      if (file.type === "image/png" || file.type === "image/jpeg") {
        if (local) {
          setProgress("Starting offline text recognition…");
          const { readLocalImage } = await import("../../services/timetable/localOcr");
          setRawText(await readLocalImage(file, setProgress));
          setNote("Image read on device. Check every field and correct any errors before analysis.");
          return;
        }
        const data = await new Promise<string>((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("Could not read image"));
          reader.readAsDataURL(file);
        });
        const result = await api<{text:string}>("/ai/timetable-image","POST",{mimeType:file.type,data},70000);
        setRawText(result.text); setNote("Check the extracted text and correct unclear rows before analysis.");
      } else {
        if (!/\.txt$/i.test(file.name) || file.size > 32000) throw new Error("Choose a PNG, JPEG or short text file.");
        const text = await file.text(); if(text.length > 8000) throw new Error("Use at most 8,000 characters.");
        setRawText(text);
      }
    } catch(e) {setError(e instanceof Error ? e.message : "Upload failed");}
    finally {setBusy(false); setProgress("");}

  };

  return (
    <div className="space-y-4">
      <fieldset disabled={busy} className="min-w-0 bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3"
        onChange={() => { edited.current = true; setReview(null); setLineErrors([]); setError(""); setNote(""); }}>
        {currentUser?.role === "COLLEGE_ADMIN" && <label>Department <select value={deptCode} onChange={e=>{setSelectedDept(e.target.value);setCourse("");setReview(null)}}>{departments.map(d=><option key={d.id}>{d.code}</option>)}</select></label>}
        {local && <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-2">
          <strong>Offline timetable allotment</strong>
          <p>Use a clear English image with one class per line and | or ; separators. Recognition runs on this device. Review the text before approval.</p>
          {deptCode === "CCET" && <div className="flex flex-wrap gap-2">
            <p className="w-full font-semibold">Example · BCA semester 5 · No section</p>
            <div className="w-full overflow-x-auto rounded-lg border bg-white">
              <img className="w-[680px] max-w-none" src="/sample-timetable.png" alt="Sample timetable showing Computer Networks on Monday and Database Systems on Tuesday" />
            </div>
            <button type="button" className="rounded-xl bg-slate-900 text-white p-3" onClick={async () => {
              setCourse("BCA"); setSemester(5); setSection(""); setReview(null); setBusy(true);
              try {
                const r = await fetch("/sample-timetable.png");
                if (!r.ok) throw new Error();
                await readFile(new File([await r.blob()], "sample.png", {type:"image/png"}));
              } catch { setError("Sample image unavailable. Use example text."); } finally { setBusy(false); }
            }}>Scan example image</button>
            <button type="button" className="rounded-xl border p-3" onClick={() => {
              setCourse("BCA"); setSemester(5); setSection(""); setRawText(sample);
              setReview(null); setError(""); setLineErrors([]); setNote("");
            }}>Use example text</button>
          </div>}
          {progress && <p role="status">{progress}</p>}
        </div>}
        <label className="block text-sm">Section (leave blank for an unsectioned class) <input maxLength={10} value={section} onChange={e=>{setSection(e.target.value.trim().toUpperCase());setReview(null)}} /></label>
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
              value={code ?? ""}
              onChange={(e) => setCourse(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code ?? c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Semester
            <input
              type="number"
              min={1}
              max={activeCourse?.totalSemesters ?? 12}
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
            <span>Upload text or image</span>
            <input
              type="file"
              aria-label="Upload timetable file" disabled={busy} accept=".txt,image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }}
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
      </fieldset>

      {review && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3 break-words">
          <h3 className="text-sm font-bold text-slate-900">
            Review changes · {review.departmentCode} · {review.course} semester {review.semester} {review.section && `· Section ${review.section}`}
          </h3>
          {local && <p className="text-xs text-slate-700">{review.extracted.length} sessions · Matched faculty: {Object.keys(review.facultyMap).join(", ") || "None"}. Approval replaces this class’s local schedule.</p>}
          {review.unmatchedFaculty.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                No faculty account matches: {review.unmatchedFaculty.join(", ")}
                . {local ? "Correct the names and analyse again." : "Unmatched classes stay in the timetable without a faculty assignment."}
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
              <li>Correct the source and analyse it again before approval.</li>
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
                  No differences from the current timetable. Edit a room or time above and analyse again to show an update.
                </li>
              )}
          </ul>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy || (local && !!(review.unmatchedFaculty.length || review.ambiguousFaculty.length)) || !!review.errors.length || !(review.diff.added.length || review.diff.changed.length || review.diff.removed.length)}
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
