import { useState } from "react";
import { Download, GraduationCap, Send } from "lucide-react";
import { useApp } from "../../context/AppState";
import { useAuth } from "../../context/AuthState";
import { csv, exportText } from "../../services/exportService";

export function FacultyStudentRosterView() {
  const { currentUser, mode } = useAuth();
  const { teachingGroups, selectedClassId, setSelectedClassId, setCurrentTab,
    feedState, refreshAllData, showToast } = useApp();
  const [query, setQuery] = useState("");
  const group = teachingGroups.find(g => g.id === selectedClassId) ?? teachingGroups[0];
  if (feedState === "loading") return <p role="status">Loading class roster…</p>;
  if (feedState === "error") return <button onClick={() => void refreshAllData()}>Could not load the roster. Retry</button>;
  if (!group) return <p>No classes assigned to your account.</p>;

  const term = query.trim().toLowerCase();
  const rows = group.roster.filter(s => [s.name, s.studentOrEmpId, s.email]
    .some(field => field.toLowerCase().includes(term)));
  function download() {
    const data = csv([["Student", "Enrollment number", "Email"],
      ...rows.map(s => [s.name, s.studentOrEmpId, s.email])]);
    void exportText("class-roster.csv", data, "text/csv")
      .catch(() => showToast("Could not export this roster.", "error"));
  }
  return (
    <div className="space-y-4 pb-16 text-left">
      <div className="co-surface-banner rounded-3xl p-5 text-white">
        <div className="flex gap-2 text-xs items-center"><GraduationCap size={18} />
          {currentUser?.departmentCode} · {mode === "demo" ? "Sample roster" : "Assigned classes"}
        </div>
        <h1 className="mt-2 text-xl font-bold">Student roster</h1>
        <p className="mt-1 text-sm">{group.studentCount} enrolled · {group.subjectName}</p>
      </div>
      <div className="rounded-2xl bg-white p-4 space-y-4 border border-slate-200">
        <label className="block text-sm font-semibold">Assigned class
          <select value={group.id} onChange={e => { setSelectedClassId(e.target.value); setQuery(""); }}
            className="block mt-1 w-full border rounded-xl p-3">
            {teachingGroups.map(g => <option key={g.id} value={g.id}>
              {g.course} · Sem {g.semester} {g.section && "· Section " + g.section} · {g.subjectCode}
            </option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 text-sm">
          <button className="flex items-center gap-2 p-3 rounded-xl bg-slate-900 text-white"
            onClick={() => { setSelectedClassId(group.id); setCurrentTab("class-notices"); }}>
            <Send size={16} /> Message class
          </button>
          <button className="flex items-center gap-2 p-3 rounded-xl bg-slate-100 disabled:opacity-50"
            disabled={!rows.length} onClick={download}><Download size={16} /> Export CSV</button>
        </div>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          aria-label="Search roster" placeholder="Name, enrollment number or email"
          className="w-full rounded-xl border p-3 text-sm" />
        {!rows.length && <p role="status">{group.roster.length ? "No students matched your search." : "No active students in this class."}</p>}
        <ul className="divide-y divide-slate-100 text-sm [overflow-wrap:anywhere]">
          {rows.map(s => <li key={s.id} className="py-3">
            <strong>{s.name}</strong> · {s.studentOrEmpId}
            <a className="block text-indigo-700 underline py-2" href={"mailto:" + s.email}>{s.email}</a>
          </li>)}
        </ul>
      </div>
    </div>
  );
}
