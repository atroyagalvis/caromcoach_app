import { useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Clock,
  Layers,
  Pencil,
  Plus,
  Target,
  Trophy,
} from "lucide-react";
import type { Skill, TrainingProgram } from "../types.ts";
import { ProgramFormModal } from "./ProgramFormModal.tsx";

interface ProgramsPanelProps {
  programs: TrainingProgram[];
  skills: Skill[];
  activeProgramId: string | null;
  onSelectProgram: (programId: string | null) => Promise<void> | void;
  onProgramsUpdated: () => Promise<void> | void;
}

export function ProgramsPanel({
  programs,
  skills,
  activeProgramId,
  onSelectProgram,
  onProgramsUpdated,
}: ProgramsPanelProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [modalState, setModalState] = useState<
    { mode: "create" } | { mode: "edit"; program: TrainingProgram } | null
  >(null);

  const skillById = useMemo(
    () => new Map(skills.map((s) => [s.id, s])),
    [skills]
  );

  const archivedCount = useMemo(
    () => programs.filter((p) => p.archivedAt !== null).length,
    [programs]
  );

  const visiblePrograms = useMemo(
    () => programs.filter((p) => showArchived || p.archivedAt === null),
    [programs, showArchived]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border transition-colors ${
                showArchived
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              {showArchived
                ? `Hiding Archived (${archivedCount})`
                : `Archived (${archivedCount})`}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setModalState({ mode: "create" })}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          New Program
        </button>
      </div>

      {visiblePrograms.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-4">
          <Layers className="w-10 h-10 mx-auto text-slate-300" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-700">
              No training programs yet
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Group skills and set discipline-specific priorities and objectives
              (e.g. Libre vs. 3 Bandes).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalState({ mode: "create" })}
            className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create First Program
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePrograms.map((program) => {
            const isArchived = program.archivedAt !== null;
            const isActive = !isArchived && program.id === activeProgramId;
            const assignedSkills = program.skills
              .slice()
              .sort((a, b) => b.priority - a.priority)
              .map((ps) => ({
                assignment: ps,
                skill: skillById.get(ps.skillId),
              }))
              .filter((x) => x.skill !== undefined);

            return (
              <div
                key={program.id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  isActive
                    ? "bg-blue-50/40 border-blue-300 shadow-sm"
                    : "bg-white border-slate-200 shadow-xs"
                } ${isArchived ? "opacity-65" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900 text-base truncate">
                        {program.name}
                      </h3>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-600 text-white">
                          <CheckCircle2 className="w-3 h-3" />
                          Active
                        </span>
                      )}
                      {isArchived && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Archived
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                        {program.discipline ?? "Mixed Disciplines"}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {assignedSkills.length}{" "}
                        {assignedSkills.length === 1 ? "skill" : "skills"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectProgram(isActive ? null : program.id)
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                          isActive
                            ? "bg-white border border-blue-200 text-blue-700 hover:bg-blue-50"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        {isActive ? "Active" : "Activate"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setModalState({ mode: "edit", program })
                      }
                      className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                      aria-label={`Edit ${program.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {program.description && (
                  <p className="text-xs text-slate-500">
                    {program.description}
                  </p>
                )}

                {/* Measurable Objectives Strip */}
                {(program.weeklyMinutesTarget ||
                  program.targetMatchAverage ||
                  program.targetHighRun) && (
                  <div className="flex flex-wrap gap-1.5">
                    {program.weeklyMinutesTarget && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
                        <Clock className="w-3 h-3" />
                        {program.weeklyMinutesTarget}m / week
                      </span>
                    )}
                    {program.targetMatchAverage && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
                        <Target className="w-3 h-3" />
                        Avg {program.targetMatchAverage}
                      </span>
                    )}
                    {program.targetHighRun && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-100">
                        <Trophy className="w-3 h-3" />
                        Run {program.targetHighRun}
                      </span>
                    )}
                  </div>
                )}

                {program.goalNotes && (
                  <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 italic">
                    "{program.goalNotes}"
                  </div>
                )}

                {/* Assigned Skills Chips */}
                {assignedSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                    {assignedSkills.map(({ skill, assignment }) => (
                      <span
                        key={assignment.skillId}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full"
                      >
                        <span>{skill!.icon}</span>
                        <span>{skill!.name}</span>
                        <span className="text-slate-400">
                          P{assignment.priority}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modalState && (
        <ProgramFormModal
          program={modalState.mode === "edit" ? modalState.program : null}
          skills={skills}
          onClose={() => setModalState(null)}
          onSaved={onProgramsUpdated}
        />
      )}
    </div>
  );
}
