import { Layers, Settings2 } from "lucide-react";
import type { TrainingProgram } from "../types.ts";

interface ProgramSwitcherProps {
  programs: TrainingProgram[];
  activeProgramId: string | null;
  onSelectProgram: (programId: string | null) => Promise<void> | void;
  onManagePrograms?: () => void;
}

export function ProgramSwitcher({
  programs,
  activeProgramId,
  onSelectProgram,
  onManagePrograms,
}: ProgramSwitcherProps) {
  const activePrograms = programs.filter((p) => p.archivedAt === null);
  const current =
    activePrograms.find((p) => p.id === activeProgramId) ?? null;

  if (activePrograms.length === 0 && !onManagePrograms) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-3 py-2 shadow-xs">
      <Layers className="w-4 h-4 text-blue-600 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        {activePrograms.length > 0 ? (
          <select
            aria-label="Active training program"
            value={current?.id ?? ""}
            onChange={(e) => onSelectProgram(e.target.value || null)}
            className="w-full bg-transparent text-xs font-bold text-slate-800 outline-none truncate cursor-pointer"
          >
            <option value="">All Skills (No Program Filter)</option>
            {activePrograms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.discipline ? ` · ${p.discipline}` : " · Mixed"} (
                {p.skills.length}{" "}
                {p.skills.length === 1 ? "skill" : "skills"})
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-semibold text-slate-500">
            No training programs yet
          </span>
        )}
      </div>
      {current?.discipline && (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 flex-shrink-0 hidden sm:inline-block">
          {current.discipline}
        </span>
      )}
      {onManagePrograms && (
        <button
          type="button"
          onClick={onManagePrograms}
          className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 flex-shrink-0 transition-colors"
          title="Manage Training Programs"
        >
          <Settings2 className="w-3 h-3" />
          {activePrograms.length > 0 ? "Manage" : "Create"}
        </button>
      )}
    </div>
  );
}
