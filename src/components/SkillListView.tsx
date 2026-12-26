import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FileJson,
  Image as ImageIcon,
  Pencil,
  Plus,
  Target,
  X,
} from "lucide-react";
import {
  GAME_MODALITIES,
  type DrillSummary,
  type Skill,
  type TrainingProgram,
} from "../types.ts";
import {
  getDrillInstructionImage,
  updateSkillPriorities,
} from "../db/repository.ts";
import { drillHasModality, drillMatchesModality, type CatalogStats } from "../lib/stats.ts";
import { SkillFormModal } from "./SkillFormModal.tsx";
import { DrillFormModal } from "./DrillFormModal.tsx";
import { ProgramsPanel } from "./ProgramsPanel.tsx";

interface SkillListViewProps {
  skills: Skill[];
  programs: TrainingProgram[];
  activeProgramId: string | null;
  initialSubTab?: "skills" | "programs";
  catalogStats: CatalogStats;
  onSkillsUpdated: () => Promise<void> | void;
  onProgramsUpdated: () => Promise<void> | void;
  onSelectProgram: (programId: string | null) => Promise<void> | void;
  onOpenTransfer: () => void;
}

export function SkillListView({
  skills,
  programs,
  activeProgramId,
  initialSubTab = "skills",
  catalogStats,
  onSkillsUpdated,
  onProgramsUpdated,
  onSelectProgram,
  onOpenTransfer,
}: SkillListViewProps) {
  const [subTab, setSubTab] = useState<"skills" | "programs">(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [selectedModality, setSelectedModality] = useState<string>("ALL");
  const [showArchived, setShowArchived] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [expandedSkillIds, setExpandedSkillIds] = useState<Set<string>>(
    () => new Set()
  );

  const [skillModalState, setSkillModalState] = useState<
    { mode: "create" } | { mode: "edit"; skill: Skill } | null
  >(null);

  const [drillModalState, setDrillModalState] = useState<
    | { mode: "create"; defaultSkillId: string }
    | { mode: "edit"; drill: DrillSummary }
    | null
  >(null);

  const [previewImage, setPreviewImage] = useState<{
    name: string;
    url: string;
  } | null>(null);

  const modalityFilters = useMemo(() => {
    const custom = new Set<string>(GAME_MODALITIES);
    for (const s of skills) {
      for (const m of s.modalities) custom.add(m);
      for (const d of s.drills) {
        for (const m of d.modalities) custom.add(m);
      }
    }
    return ["ALL", ...Array.from(custom)];
  }, [skills]);

  const archivedCount = useMemo(() => {
    let count = 0;
    for (const s of skills) {
      if (s.archivedAt !== null) {
        count += 1;
      } else {
        for (const d of s.drills) {
          if (d.archivedAt !== null) count += 1;
        }
      }
    }
    return count;
  }, [skills]);

  const untaggedDrillsCount = useMemo(() => {
    let count = 0;
    for (const s of skills) {
      if (s.archivedAt !== null) continue;
      for (const d of s.drills) {
        if (d.archivedAt === null && !drillHasModality(d)) count += 1;
      }
    }
    return count;
  }, [skills]);

  const activeSkillsOrdered = useMemo(
    () => skills.filter((s) => s.archivedAt === null),
    [skills]
  );

  const displayedSkills = useMemo(() => {
    return skills
      .filter((skill) => showArchived || skill.archivedAt === null)
      .map((skill) => {
        const visibleDrills = skill.drills.filter((d) => {
          if (!showArchived && d.archivedAt !== null) return false;
          if (selectedModality === "ALL") return true;
          return drillMatchesModality(d, selectedModality);
        });
        return { skill, visibleDrills };
      })
      .filter(({ skill, visibleDrills }) => {
        if (selectedModality === "ALL") return true;
        return (
          visibleDrills.length > 0 ||
          skill.modalities.includes(selectedModality)
        );
      });
  }, [skills, showArchived, selectedModality]);

  const allDisplayedExpanded =
    displayedSkills.length > 0 &&
    displayedSkills.every(({ skill }) => expandedSkillIds.has(skill.id));

  function toggleSkillExpanded(skillId: string) {
    setExpandedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(skillId)) {
        next.delete(skillId);
      } else {
        next.add(skillId);
      }
      return next;
    });
  }

  function handleToggleAllExpanded() {
    if (allDisplayedExpanded) {
      setExpandedSkillIds(new Set());
    } else {
      setExpandedSkillIds(
        new Set(displayedSkills.map(({ skill }) => skill.id))
      );
    }
  }

  async function openImagePreview(drill: DrillSummary) {
    try {
      const url = await getDrillInstructionImage(drill.id);
      if (url) {
        setPreviewImage({ name: drill.name, url });
      }
    } catch {
      // Ignore if image fails to load
    }
  }

  async function handleReorderSkill(skillId: string, direction: "up" | "down") {
    if (reordering) return;
    const idx = activeSkillsOrdered.findIndex((s) => s.id === skillId);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= activeSkillsOrdered.length) return;

    const reordered = activeSkillsOrdered.slice();
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    // Ensure strictly descending priorities matching the new order
    const updates: Array<{ id: string; priority: number }> = [];
    const total = reordered.length;
    for (let i = 0; i < total; i++) {
      updates.push({
        id: reordered[i].id,
        priority: (total - i) * 5,
      });
    }

    setReordering(true);
    try {
      await updateSkillPriorities(updates);
      await onSkillsUpdated();
    } finally {
      setReordering(false);
    }
  }

  return (
    <div className="flex-1 p-6 pb-28 overflow-y-auto animate-fade-in">
      <div className="flex justify-between items-start gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {subTab === "programs" ? "Training Programs" : "Skills Library"}
          </h1>
          <p className="text-sm text-slate-500">
            {subTab === "programs"
              ? "Curate discipline skill sets, priorities & objectives."
              : "Define skills, drills, modalities & backups."}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onOpenTransfer}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            aria-label="Import, Export & Backup"
            title="Import / Export JSON"
          >
            <FileJson className="w-4 h-4" />
          </button>
          {subTab === "skills" && (
            <button
              type="button"
              onClick={() => setSkillModalState({ mode: "create" })}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              Skill
            </button>
          )}
        </div>
      </div>

      {/* Segmented Switcher: Programs | Skills Library */}
      <div className="grid grid-cols-2 gap-1 bg-slate-200/75 p-1 rounded-xl mb-5">
        <button
          type="button"
          onClick={() => setSubTab("programs")}
          className={`py-2 rounded-lg text-xs font-bold transition-colors ${
            subTab === "programs"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          Programs ({programs.filter((p) => p.archivedAt === null).length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("skills")}
          className={`py-2 rounded-lg text-xs font-bold transition-colors ${
            subTab === "skills"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          Skills Library ({activeSkillsOrdered.length})
        </button>
      </div>

      {subTab === "programs" ? (
        <ProgramsPanel
          programs={programs}
          skills={skills}
          activeProgramId={activeProgramId}
          onSelectProgram={onSelectProgram}
          onProgramsUpdated={onProgramsUpdated}
        />
      ) : (
        <>
      {skills.length > 0 && (
        <div className="space-y-3 mb-5">
          <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
            {modalityFilters.map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setSelectedModality(mod)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  selectedModality === mod
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {mod === "ALL" ? "All Modalities" : mod}
              </button>
            ))}
          </div>

          {(displayedSkills.length > 0 || archivedCount > 0) && (
            <div className="flex items-center justify-between gap-2">
              {displayedSkills.length > 0 ? (
                <button
                  type="button"
                  onClick={handleToggleAllExpanded}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 transition-colors"
                >
                  {allDisplayedExpanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      Collapse All
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      Expand All
                    </>
                  )}
                </button>
              ) : (
                <span />
              )}

              {archivedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border transition-colors ${
                    showArchived
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  {showArchived
                    ? `Hiding Archived (${archivedCount})`
                    : `Show Archived (${archivedCount})`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {untaggedDrillsCount > 0 && (
        <div className="mb-5 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            {untaggedDrillsCount} drill(s) are missing a mandatory modality tag
            and are ignored during training. Edit them below to assign a
            modality.
          </span>
        </div>
      )}

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-md w-full bg-slate-900 rounded-2xl p-4 space-y-3 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center text-white">
              <h3 className="font-bold text-sm truncate pr-4">
                {previewImage.name}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 bg-slate-800 rounded-full text-slate-300 hover:text-white"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-950"
            />
          </div>
        </div>
      )}

      {skillModalState && (
        <SkillFormModal
          skill={
            skillModalState.mode === "edit" ? skillModalState.skill : null
          }
          sessionCount={
            skillModalState.mode === "edit"
              ? (catalogStats.skillStats.get(skillModalState.skill.id)
                  ?.sessionCount ?? 0)
              : 0
          }
          onClose={() => setSkillModalState(null)}
          onSaved={onSkillsUpdated}
        />
      )}

      {drillModalState && (
        <DrillFormModal
          drill={drillModalState.mode === "edit" ? drillModalState.drill : null}
          defaultSkillId={
            drillModalState.mode === "create"
              ? drillModalState.defaultSkillId
              : drillModalState.drill.skillId
          }
          skills={skills}
          sessionCount={
            drillModalState.mode === "edit"
              ? (catalogStats.drillStats.get(drillModalState.drill.id)
                  ?.sessionCount ?? 0)
              : 0
          }
          onClose={() => setDrillModalState(null)}
          onSaved={async () => {
            if (drillModalState.mode === "create") {
              const targetSkillId = drillModalState.defaultSkillId;
              setExpandedSkillIds((prev) => {
                const next = new Set(prev);
                next.add(targetSkillId);
                return next;
              });
            }
            await onSkillsUpdated();
          }}
        />
      )}

      {skills.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-4">
          <Target className="w-10 h-10 mx-auto text-slate-300" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-700">
              No skills or drills stored yet
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Create your first skill and drills directly here, or import a
              CaromCoach JSON syllabus from your PC.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            <button
              type="button"
              onClick={() => setSkillModalState({ mode: "create" })}
              className="px-4 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create First Skill
            </button>
            <button
              type="button"
              onClick={onOpenTransfer}
              className="px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100"
            >
              <FileJson className="w-4 h-4 text-blue-600" />
              Import JSON
            </button>
          </div>
        </div>
      ) : displayedSkills.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-8 text-center text-slate-500 text-sm">
          No skills or drills match the{" "}
          <span className="font-bold text-slate-700">{selectedModality}</span>{" "}
          filter.
        </div>
      ) : (
        <div className="space-y-3">
          {displayedSkills.map(({ skill, visibleDrills }) => {
            const isArchived = skill.archivedAt !== null;
            const isExpanded = expandedSkillIds.has(skill.id);
            const panelId = `skill-drills-${skill.id}`;
            const untaggedInSkill = visibleDrills.filter(
              (d) => d.archivedAt === null && !drillHasModality(d)
            ).length;
            const activeIndex = activeSkillsOrdered.findIndex(
              (s) => s.id === skill.id
            );
            const canMoveUp = !isArchived && activeIndex > 0;
            const canMoveDown =
              !isArchived &&
              activeIndex !== -1 &&
              activeIndex < activeSkillsOrdered.length - 1;

            return (
              <div
                key={skill.id}
                className={`rounded-2xl border p-3.5 transition-colors ${
                  isExpanded
                    ? "bg-slate-50/80 border-blue-200/80"
                    : "bg-white border-slate-200/80 shadow-xs"
                } ${isArchived ? "opacity-65" : ""}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSkillExpanded(skill.id)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      className="flex items-center gap-2 flex-1 min-w-0 text-left group"
                    >
                      <span className="text-2xl flex-shrink-0">
                        {skill.icon}
                      </span>
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <h3 className="font-bold text-slate-900 group-hover:text-blue-700 underline decoration-blue-500/30 decoration-4 underline-offset-4 truncate transition-colors">
                          {skill.name}
                        </h3>
                        {isArchived && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Archived
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      {!isArchived && (
                        <>
                          <button
                            type="button"
                            disabled={!canMoveUp || reordering}
                            onClick={() => handleReorderSkill(skill.id, "up")}
                            className="p-1.5 rounded-lg bg-slate-100/80 text-slate-500 hover:bg-slate-200 disabled:opacity-25 transition-colors"
                            aria-label={`Increase priority of ${skill.name}`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveDown || reordering}
                            onClick={() => handleReorderSkill(skill.id, "down")}
                            className="p-1.5 rounded-lg bg-slate-100/80 text-slate-500 hover:bg-slate-200 disabled:opacity-25 transition-colors"
                            aria-label={`Decrease priority of ${skill.name}`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDrillModalState({
                                mode: "create",
                                defaultSkillId: skill.id,
                              })
                            }
                            className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                            aria-label={`Add drill to ${skill.name}`}
                            title="Add drill"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setSkillModalState({ mode: "edit", skill })
                        }
                        className="p-1.5 rounded-lg bg-slate-100/80 text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                        aria-label={`Edit ${skill.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                        Prio {skill.priority}
                      </span>
                      {untaggedInSkill > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" />
                          {untaggedInSkill} untagged
                        </span>
                      )}
                      {skill.modalities.map((m) => (
                        <span
                          key={m}
                          className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full"
                        >
                          {m}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSkillExpanded(skill.id)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={
                        isExpanded
                          ? `Collapse drills for ${skill.name}`
                          : `Expand drills for ${skill.name}`
                      }
                      className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border transition-colors flex-shrink-0 ${
                        isExpanded
                          ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
                      }`}
                    >
                      <span>
                        {visibleDrills.length}{" "}
                        {visibleDrills.length === 1 ? "drill" : "drills"}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    id={panelId}
                    className="mt-3 pt-3 border-t border-slate-200/70 animate-fade-in"
                  >
                    {visibleDrills.length === 0 ? (
                      <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-4 text-center text-xs text-slate-400">
                        No drills yet.{" "}
                        {!isArchived && (
                          <button
                            type="button"
                            onClick={() =>
                              setDrillModalState({
                                mode: "create",
                                defaultSkillId: skill.id,
                              })
                            }
                            className="text-blue-600 font-bold hover:underline"
                          >
                            Add first drill
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleDrills.map((drill) => {
                          const dStats = catalogStats.drillStats.get(drill.id);
                          const drillArchived = drill.archivedAt !== null;
                          const missingModality = !drillHasModality(drill);

                          return (
                            <div
                              key={drill.id}
                              className={`bg-white border p-4 rounded-2xl shadow-sm text-left w-full ${
                                missingModality
                                  ? "border-amber-300 bg-amber-50/30"
                                  : "border-slate-100"
                              } ${drillArchived ? "opacity-65" : ""}`}
                            >
                              <div className="flex justify-between items-start gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-semibold text-sm text-slate-900">
                                      {drill.name}
                                    </h4>
                                    {drillArchived && (
                                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                        Archived
                                      </span>
                                    )}
                                  </div>
                                  {drill.description && (
                                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                                      {drill.description}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap gap-1 mt-2">
                                    {missingModality ? (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                        <AlertTriangle className="w-3 h-3" />
                                        Missing modality (ignored)
                                      </span>
                                    ) : (
                                      drill.modalities.map((m) => (
                                        <span
                                          key={m}
                                          className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full"
                                        >
                                          {m}
                                        </span>
                                      ))
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase whitespace-nowrap ${
                                      drill.difficulty === "Beginner"
                                        ? "bg-green-50 text-green-600"
                                        : drill.difficulty === "Intermediate"
                                          ? "bg-orange-50 text-orange-600"
                                          : "bg-red-50 text-red-600"
                                    }`}
                                  >
                                    {drill.difficulty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrillModalState({
                                        mode: "edit",
                                        drill,
                                      })
                                    }
                                    className="p-1.5 bg-slate-50 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                    aria-label={`Edit ${drill.name}`}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-3 flex items-center justify-between gap-4 text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="flex items-center gap-1">
                                    <Target className="w-3 h-3" /> Target:{" "}
                                    {drill.targetValue}
                                    {drill.evaluationType === "success_rate" &&
                                    drill.attemptsPerSet
                                      ? ` / ${drill.attemptsPerSet}`
                                      : ""}{" "}
                                    ({drill.evaluationType.replace("_", " ")})
                                  </span>
                                  {dStats && dStats.sessionCount > 0 && (
                                    <span className="text-slate-500">
                                      · {dStats.sessionCount} ses.
                                    </span>
                                  )}
                                </div>
                                {drill.hasInstructionImage && (
                                  <button
                                    type="button"
                                    onClick={() => openImagePreview(drill)}
                                    className="text-blue-500 hover:underline flex items-center gap-1 flex-shrink-0"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    View Diagram
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
