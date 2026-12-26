import { useState } from "react";
import { Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { GAME_MODALITIES, type Skill } from "../types.ts";
import {
  addSkill,
  deleteSkill,
  setSkillArchived,
  updateSkill,
} from "../db/repository.ts";
import { sanitizeUnsignedIntInput } from "../lib/matches.ts";

interface SkillFormModalProps {
  skill: Skill | null;
  sessionCount: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const ICON_PRESETS = ["🎯", "🎱", "📐", "🔥", "🧭", "⚡", "🏆", "🧠", "🌀", "💎"];

export function SkillFormModal({
  skill,
  sessionCount,
  onClose,
  onSaved,
}: SkillFormModalProps) {
  const isEditing = skill !== null;
  const [name, setName] = useState(skill?.name ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [icon, setIcon] = useState(skill?.icon ?? "🎯");
  const [priorityInput, setPriorityInput] = useState(
    String(skill?.priority ?? 10)
  );
  const [modalities, setModalities] = useState<string[]>(
    skill?.modalities ?? []
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function toggleModality(mod: string) {
    setModalities((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Skill name is required.");
      return;
    }
    const parsedPriority = priorityInput.trim()
      ? Number.parseInt(priorityInput.trim(), 10)
      : 10;
    const safePriority = Math.max(
      1,
      Math.min(100, Number.isFinite(parsedPriority) ? parsedPriority : 10)
    );
    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await updateSkill({
          id: skill.id,
          name,
          description,
          icon,
          priority: safePriority,
          modalities,
        });
      } else {
        await addSkill({
          name,
          description,
          icon,
          priority: safePriority,
          modalities,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save skill.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive() {
    if (!skill) return;
    setSaving(true);
    setError(null);
    try {
      await setSkillArchived(skill.id, skill.archivedAt === null);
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
    if (!skill) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await deleteSkill(skill.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete skill.");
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
        className="bg-white rounded-3xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {isEditing ? "Edit Skill" : "New Skill"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"
            aria-label="Close skill dialog"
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
              Skill Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rappel long, Série américaine"
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5">
              Icon
            </label>
            <div className="flex items-center gap-2 mb-2">
              <input
                type="text"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                maxLength={4}
                className="w-14 text-center text-xl border border-slate-200 rounded-xl py-2 focus:border-blue-500 outline-none"
                aria-label="Custom icon"
              />
              <div className="flex flex-wrap gap-1.5 flex-1">
                {ICON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setIcon(preset)}
                    className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border transition-colors ${
                      icon === preset
                        ? "border-blue-500 bg-blue-50"
                        : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Priority (higher = recommended more often)
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="10"
              value={priorityInput}
              onChange={(e) =>
                setPriorityInput(sanitizeUnsignedIntInput(e.target.value))
              }
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Default Modalities (optional pre-fill for new drills)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GAME_MODALITIES.map((mod) => {
                const active = modalities.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleModality(mod)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {mod}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Key cues or technical focus for this skill..."
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-500/30 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Skill"
                : "Create Skill"}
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
              {skill.archivedAt === null ? (
                <>
                  <Archive className="w-4 h-4" />
                  Archive Skill (Preserves Session History)
                </>
              ) : (
                <>
                  <ArchiveRestore className="w-4 h-4 text-emerald-600" />
                  Restore Skill to Active Library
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
                ? sessionCount > 0
                  ? `Confirm Delete (Wipes ${skill.drills.length} drills & ${sessionCount} sessions)`
                  : `Confirm Permanent Delete (${skill.drills.length} drills)`
                : "Delete Permanently"}
            </button>
            {confirmDelete && sessionCount > 0 && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 text-center">
                Tip: Use Archive instead to keep your {sessionCount} past
                training sessions in Stats.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
