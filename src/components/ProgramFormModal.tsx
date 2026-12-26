import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  GAME_MODALITIES,
  type ProgramSkillAssignment,
  type Skill,
  type TrainingProgram,
} from "../types.ts";
import {
  addTrainingProgram,
  deleteTrainingProgram,
  setTrainingProgramArchived,
  updateTrainingProgram,
} from "../db/repository.ts";
import {
  sanitizeUnsignedDecimalInput,
  sanitizeUnsignedIntInput,
} from "../lib/matches.ts";
import { drillMatchesModality } from "../lib/stats.ts";

interface ProgramFormModalProps {
  program: TrainingProgram | null;
  skills: Skill[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

interface DraftSkillItem {
  skillId: string;
  priorityInput: string;
  targetMasteryInput: string;
}

export function ProgramFormModal({
  program,
  skills,
  onClose,
  onSaved,
}: ProgramFormModalProps) {
  const isEditing = program !== null;

  const activeLibrarySkills = useMemo(
    () => skills.filter((s) => s.archivedAt === null),
    [skills]
  );

  const [name, setName] = useState(program?.name ?? "");
  const [discipline, setDiscipline] = useState<string>(
    program?.discipline ?? ""
  );
  const [description, setDescription] = useState(program?.description ?? "");
  const [goalNotes, setGoalNotes] = useState(program?.goalNotes ?? "");
  const [weeklyMinutesInput, setWeeklyMinutesInput] = useState(
    program?.weeklyMinutesTarget ? String(program.weeklyMinutesTarget) : ""
  );
  const [targetAvgInput, setTargetAvgInput] = useState(
    program?.targetMatchAverage !== null &&
      program?.targetMatchAverage !== undefined
      ? String(program.targetMatchAverage)
      : ""
  );
  const [targetHighRunInput, setTargetHighRunInput] = useState(
    program?.targetHighRun ? String(program.targetHighRun) : ""
  );
  const [activateOnCreate, setActivateOnCreate] = useState(!isEditing);

  const [selectedSkills, setSelectedSkills] = useState<DraftSkillItem[]>(() => {
    if (!program) return [];
    return program.skills
      .slice()
      .sort((a, b) => b.priority - a.priority || a.sortOrder - b.sortOrder)
      .map((ps) => ({
        skillId: ps.skillId,
        priorityInput: String(ps.priority),
        targetMasteryInput:
          ps.targetMasteryPct !== null ? String(ps.targetMasteryPct) : "",
      }));
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedSkillMap = useMemo(
    () => new Map(selectedSkills.map((item) => [item.skillId, item])),
    [selectedSkills]
  );

  const skillById = useMemo(
    () => new Map(skills.map((s) => [s.id, s])),
    [skills]
  );

  const disciplineOptions = useMemo(() => {
    const set = new Set<string>(GAME_MODALITIES);
    if (discipline) set.add(discipline);
    for (const s of skills) {
      for (const d of s.drills) {
        for (const m of d.modalities) set.add(m);
      }
    }
    return Array.from(set);
  }, [skills, discipline]);

  function toggleSkill(skill: Skill) {
    setSelectedSkills((prev) => {
      if (prev.some((item) => item.skillId === skill.id)) {
        return prev.filter((item) => item.skillId !== skill.id);
      }
      return [
        ...prev,
        {
          skillId: skill.id,
          priorityInput: String(skill.priority || 10),
          targetMasteryInput: "85",
        },
      ];
    });
  }

  function handleAutoSelectForDiscipline() {
    const matching = activeLibrarySkills.filter((skill) => {
      const activeDrills = skill.drills.filter((d) => d.archivedAt === null);
      if (!discipline) {
        return activeDrills.length > 0;
      }
      return activeDrills.some((d) => drillMatchesModality(d, discipline));
    });

    setSelectedSkills((prev) => {
      const existing = new Map(prev.map((item) => [item.skillId, item]));
      const next: DraftSkillItem[] = [];
      for (const s of matching) {
        next.push(
          existing.get(s.id) ?? {
            skillId: s.id,
            priorityInput: String(s.priority || 10),
            targetMasteryInput: "85",
          }
        );
      }
      return next;
    });
  }

  function moveSkill(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= selectedSkills.length) return;
    setSelectedSkills((prev) => {
      const copy = prev.slice();
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      // Reassign clean descending priorities matching visual order
      const total = copy.length;
      return copy.map((item, idx) => ({
        ...item,
        priorityInput: String((total - idx) * 5),
      }));
    });
  }

  function updateSkillField(
    skillId: string,
    field: "priorityInput" | "targetMasteryInput",
    value: string
  ) {
    setSelectedSkills((prev) =>
      prev.map((item) =>
        item.skillId === skillId ? { ...item, [field]: value } : item
      )
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Program name is required.");
      return;
    }
    if (selectedSkills.length === 0) {
      setError("Select at least one skill for this training program.");
      return;
    }

    const weeklyMinutesTarget = weeklyMinutesInput.trim()
      ? Number.parseInt(weeklyMinutesInput.trim(), 10)
      : null;
    const targetMatchAverage = targetAvgInput.trim()
      ? Number.parseFloat(targetAvgInput.trim())
      : null;
    const targetHighRun = targetHighRunInput.trim()
      ? Number.parseInt(targetHighRunInput.trim(), 10)
      : null;

    const assignments: ProgramSkillAssignment[] = selectedSkills.map(
      (item, idx) => {
        const parsedPrio = item.priorityInput.trim()
          ? Number.parseInt(item.priorityInput.trim(), 10)
          : 10;
        const parsedMastery = item.targetMasteryInput.trim()
          ? Number.parseInt(item.targetMasteryInput.trim(), 10)
          : null;
        return {
          skillId: item.skillId,
          priority: Math.max(
            1,
            Math.min(100, Number.isFinite(parsedPrio) ? parsedPrio : 10)
          ),
          targetMasteryPct:
            parsedMastery !== null && Number.isFinite(parsedMastery)
              ? Math.max(10, Math.min(100, parsedMastery))
              : null,
          sortOrder: idx,
        };
      }
    );

    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await updateTrainingProgram({
          id: program.id,
          name,
          discipline: discipline || null,
          description,
          goalNotes,
          weeklyMinutesTarget:
            weeklyMinutesTarget && weeklyMinutesTarget > 0
              ? weeklyMinutesTarget
              : null,
          targetMatchAverage:
            targetMatchAverage && targetMatchAverage > 0
              ? targetMatchAverage
              : null,
          targetHighRun:
            targetHighRun && targetHighRun > 0 ? targetHighRun : null,
          skills: assignments,
        });
      } else {
        await addTrainingProgram({
          name,
          discipline: discipline || null,
          description,
          goalNotes,
          weeklyMinutesTarget:
            weeklyMinutesTarget && weeklyMinutesTarget > 0
              ? weeklyMinutesTarget
              : null,
          targetMatchAverage:
            targetMatchAverage && targetMatchAverage > 0
              ? targetMatchAverage
              : null,
          targetHighRun:
            targetHighRun && targetHighRun > 0 ? targetHighRun : null,
          isActive: activateOnCreate,
          skills: assignments,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save training program."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive() {
    if (!program) return;
    setSaving(true);
    setError(null);
    try {
      await setTrainingProgramArchived(program.id, program.archivedAt === null);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update archive state."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!program) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await deleteTrainingProgram(program.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete program."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl p-6 w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {isEditing ? "Edit Training Program" : "New Training Program"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"
            aria-label="Close program dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Program Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Libre — Saison 2026, 3 Bandes Fondamentaux"
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Discipline (scopes drills &amp; match objectives)
            </label>
            <select
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none bg-white"
            >
              <option value="">Mixed / All Disciplines</option>
              {disciplineOptions.map((mod) => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Focus theme for this training block"
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          {/* Program Objectives */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Discipline Objectives (optional)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Weekly Min
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="180"
                  value={weeklyMinutesInput}
                  onChange={(e) =>
                    setWeeklyMinutesInput(
                      sanitizeUnsignedIntInput(e.target.value)
                    )
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Target Avg
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="2.50"
                  value={targetAvgInput}
                  onChange={(e) =>
                    setTargetAvgInput(
                      sanitizeUnsignedDecimalInput(e.target.value)
                    )
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  High Run
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="25"
                  value={targetHighRunInput}
                  onChange={(e) =>
                    setTargetHighRunInput(
                      sanitizeUnsignedIntInput(e.target.value)
                    )
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                Goal Notes
              </label>
              <textarea
                value={goalNotes}
                onChange={(e) => setGoalNotes(e.target.value)}
                rows={2}
                placeholder="e.g. Stabilize américaine capture >80% before regional finals"
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs focus:border-blue-500 outline-none resize-none"
              />
            </div>
          </div>

          {/* Skills Picker & Per-Program Priority */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                Program Skills ({selectedSkills.length}) *
              </label>
              <button
                type="button"
                onClick={handleAutoSelectForDiscipline}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                Auto-select{discipline ? ` (${discipline})` : ""}
              </button>
            </div>

            {activeLibrarySkills.length === 0 ? (
              <div className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
                Create skills in the Skills Library first to add them to a
                program.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeLibrarySkills.map((skill) => {
                  const isPicked = selectedSkillMap.has(skill.id);
                  const matchingDrillCount = skill.drills.filter(
                    (d) =>
                      d.archivedAt === null &&
                      drillMatchesModality(d, discipline || null)
                  ).length;
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        isPicked
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {isPicked && <Check className="w-3 h-3" />}
                      <span>{skill.icon}</span>
                      <span className="max-w-[140px] truncate">
                        {skill.name}
                      </span>
                      {discipline && (
                        <span
                          className={`text-[10px] px-1 rounded ${
                            isPicked
                              ? "bg-white/20 text-white"
                              : matchingDrillCount > 0
                                ? "bg-slate-200/80 text-slate-600"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {matchingDrillCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Skills Priority & Mastery Objective Tuning */}
            {selectedSkills.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Skill Priority &amp; Mastery Goal
                </div>
                {selectedSkills.map((item, idx) => {
                  const skill = skillById.get(item.skillId);
                  if (!skill) return null;
                  return (
                    <div
                      key={item.skillId}
                      className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    >
                      <div className="flex flex-col gap-0.5 flex-shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSkill(idx, "up")}
                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                          aria-label={`Move ${skill.name} up`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === selectedSkills.length - 1}
                          onClick={() => moveSkill(idx, "down")}
                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-25"
                          aria-label={`Move ${skill.name} down`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-lg flex-shrink-0">
                        {skill.icon}
                      </span>
                      <div className="flex-1 min-w-0 text-xs font-bold text-slate-800 truncate">
                        {skill.name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <div className="w-12">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase text-center">
                            Prio
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={item.priorityInput}
                            onChange={(e) =>
                              updateSkillField(
                                item.skillId,
                                "priorityInput",
                                sanitizeUnsignedIntInput(e.target.value)
                              )
                            }
                            className="w-full bg-white border border-slate-200 rounded-lg py-1 text-center text-xs font-bold outline-none focus:border-blue-500"
                          />
                        </div>
                        <div className="w-14">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase text-center">
                            Goal %
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            placeholder="85"
                            value={item.targetMasteryInput}
                            onChange={(e) =>
                              updateSkillField(
                                item.skillId,
                                "targetMasteryInput",
                                sanitizeUnsignedIntInput(e.target.value)
                              )
                            }
                            className="w-full bg-white border border-slate-200 rounded-lg py-1 text-center text-xs font-bold outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!isEditing && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={activateOnCreate}
                onChange={(e) => setActivateOnCreate(e.target.checked)}
                className="rounded border-slate-300"
              />
              Set as active training program right away
            </label>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-500/30 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Program"
                : "Create Program"}
          </button>
        </form>

        {isEditing && (
          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={handleToggleArchive}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              {program.archivedAt === null ? (
                <>
                  <Archive className="w-4 h-4" />
                  Archive Program (Keeps All Skills &amp; History)
                </>
              ) : (
                <>
                  <ArchiveRestore className="w-4 h-4 text-emerald-600" />
                  Restore Program
                </>
              )}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                confirmDelete
                  ? "bg-red-600 text-white"
                  : "border border-red-100 bg-red-50/70 text-red-600 hover:bg-red-100"
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmDelete
                ? "Confirm Delete Program (Skills & sessions stay intact)"
                : "Delete Program"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
