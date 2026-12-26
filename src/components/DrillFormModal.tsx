import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Camera,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  GAME_MODALITIES,
  type Difficulty,
  type DrillSummary,
  type EvaluationType,
  type Skill,
} from "../types.ts";
import {
  addDrill,
  deleteDrill,
  getDrillInstructionImage,
  setDrillArchived,
  updateDrill,
} from "../db/repository.ts";
import {
  compressImageFile,
  shouldPreferNativeCameraCapture,
} from "../lib/imageUtils.ts";
import { sanitizeUnsignedIntInput } from "../lib/matches.ts";
import { CameraCaptureModal } from "./CameraCaptureModal.tsx";

interface DrillFormModalProps {
  drill: DrillSummary | null;
  defaultSkillId: string;
  skills: Skill[];
  sessionCount: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function DrillFormModal({
  drill,
  defaultSkillId,
  skills,
  sessionCount,
  onClose,
  onSaved,
}: DrillFormModalProps) {
  const isEditing = drill !== null;
  const initialSkillId = drill?.skillId ?? defaultSkillId;
  const initialSkill = skills.find((s) => s.id === initialSkillId);

  const [skillId, setSkillId] = useState(initialSkillId);
  const [name, setName] = useState(drill?.name ?? "");
  const [description, setDescription] = useState(drill?.description ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    drill?.difficulty ?? "Intermediate"
  );
  const [evaluationType, setEvaluationType] = useState<EvaluationType>(
    drill?.evaluationType ?? "success_rate"
  );
  const [targetValueInput, setTargetValueInput] = useState(
    String(drill?.targetValue ?? 7)
  );
  const [attemptsPerSetInput, setAttemptsPerSetInput] = useState(
    String(drill?.attemptsPerSet ?? 10)
  );
  const [modalities, setModalities] = useState<string[]>(() => {
    if (drill) return drill.modalities;
    return initialSkill?.modalities.length ? [...initialSkill.modalities] : [];
  });

  const [instructionUrl, setInstructionUrl] = useState<string | null>(null);
  const [imageLoaded, setImageLoaded] = useState(
    !drill || !drill.hasInstructionImage
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const userModifiedImageRef = useRef(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const useNativeCamera = shouldPreferNativeCameraCapture();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!drill || !drill.hasInstructionImage) return;
    getDrillInstructionImage(drill.id)
      .then((url) => {
        if (!cancelled && !userModifiedImageRef.current) {
          setInstructionUrl(url);
          setImageLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled && !userModifiedImageRef.current) {
          setImageLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [drill]);

  const selectableSkills = skills.filter(
    (s) => s.archivedAt === null || s.id === skillId
  );

  function toggleModality(mod: string) {
    setError(null);
    setModalities((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  }

  function handleSkillChange(nextSkillId: string) {
    setSkillId(nextSkillId);
    // When creating a new drill and no modality has been chosen yet, pre-fill from skill
    if (!isEditing && modalities.length === 0) {
      const targetSkill = skills.find((s) => s.id === nextSkillId);
      if (targetSkill?.modalities.length) {
        setModalities([...targetSkill.modalities]);
      }
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so selecting or retaking another photo always fires onChange
    e.target.value = "";
    if (!file) return;

    setUploadingImage(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      userModifiedImageRef.current = true;
      setInstructionUrl(dataUrl);
      setImageLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not process the selected image."
      );
    } finally {
      setUploadingImage(false);
    }
  }

  function handleCameraCapture(dataUrl: string) {
    userModifiedImageRef.current = true;
    setInstructionUrl(dataUrl);
    setImageLoaded(true);
    setError(null);
    setShowCameraModal(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Drill name is required.");
      return;
    }
    if (modalities.length === 0) {
      setError(
        "At least one modality tag is mandatory. Drills without a modality are ignored."
      );
      return;
    }
    if (!skillId) {
      setError("Please select a skill for this drill.");
      return;
    }

    const parsedTarget = targetValueInput.trim()
      ? Number.parseInt(targetValueInput.trim(), 10)
      : NaN;
    if (!Number.isFinite(parsedTarget) || parsedTarget < 1) {
      setError("Target value must be at least 1.");
      return;
    }

    let safeAttempts: number | null = null;
    if (evaluationType === "success_rate") {
      const parsedAttempts = attemptsPerSetInput.trim()
        ? Number.parseInt(attemptsPerSetInput.trim(), 10)
        : NaN;
      if (!Number.isFinite(parsedAttempts) || parsedAttempts < 1) {
        setError("Attempts per set must be at least 1.");
        return;
      }
      safeAttempts = parsedAttempts;
    }

    setSaving(true);
    setError(null);
    try {
      const safeTarget = Math.max(1, parsedTarget);

      if (isEditing) {
        await updateDrill({
          id: drill.id,
          skillId,
          name,
          description,
          difficulty,
          evaluationType,
          targetValue: safeTarget,
          attemptsPerSet: safeAttempts,
          modalities,
          instructionUrl: imageLoaded ? instructionUrl : undefined,
        });
      } else {
        await addDrill({
          skillId,
          name,
          description,
          difficulty,
          evaluationType,
          targetValue: safeTarget,
          attemptsPerSet: safeAttempts,
          modalities,
          instructionUrl,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save drill.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive() {
    if (!drill) return;
    setSaving(true);
    setError(null);
    try {
      await setDrillArchived(drill.id, drill.archivedAt === null);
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
    if (!drill) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await deleteDrill(drill.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete drill.");
    } finally {
      setSaving(false);
    }
  }

  const allModalityOptions = Array.from(
    new Set<string>([...GAME_MODALITIES, ...modalities])
  );

  return (
    <>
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
            {isEditing ? "Edit Drill" : "New Drill"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"
            aria-label="Close drill dialog"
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
              Skill {isEditing ? "(Move Drill)" : "*"}
            </label>
            <select
              value={skillId}
              onChange={(e) => handleSkillChange(e.target.value)}
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none bg-white"
            >
              {selectableSkills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.name}
                  {s.archivedAt !== null ? " (Archived)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Drill Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Corner 3-cushion return"
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5">
              Modalities * <span className="font-normal text-slate-400">(required)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allModalityOptions.map((mod) => {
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
            {modalities.length === 0 && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Select at least one modality tag to save this drill.</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Setup notes, ball positions, key goal..."
              className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none bg-white"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Eval Type
              </label>
              <select
                value={evaluationType}
                onChange={(e) =>
                  setEvaluationType(e.target.value as EvaluationType)
                }
                className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none bg-white"
              >
                <option value="success_rate">Success Rate</option>
                <option value="streak">Streak</option>
                <option value="high_score">High Score</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {evaluationType === "success_rate" && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Attempts / Set
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="10"
                  value={attemptsPerSetInput}
                  onChange={(e) =>
                    setAttemptsPerSetInput(
                      sanitizeUnsignedIntInput(e.target.value)
                    )
                  }
                  className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Target Value
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="7"
                value={targetValueInput}
                onChange={(e) =>
                  setTargetValueInput(sanitizeUnsignedIntInput(e.target.value))
                }
                className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              Instruction Photo / Diagram
            </label>
            {instructionUrl && (
              <div className="mb-2 relative">
                <img
                  src={instructionUrl}
                  alt="Drill illustration preview"
                  className="w-full max-h-40 object-contain rounded-xl border border-slate-200 bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => {
                    userModifiedImageRef.current = true;
                    setInstructionUrl(null);
                    setImageLoaded(true);
                  }}
                  className="absolute top-2 right-2 bg-slate-900/75 text-white p-1 rounded-full"
                  aria-label="Remove image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {useNativeCamera ? (
                <label
                  className={`flex items-center justify-center bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl py-3 px-3 cursor-pointer text-blue-700 transition-colors ${
                    uploadingImage ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <Camera className="w-4 h-4 flex-shrink-0" />
                  <span className="ml-1.5 text-xs font-bold truncate">
                    {uploadingImage
                      ? "Processing..."
                      : instructionUrl
                        ? "Retake Photo"
                        : "Take Photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={handleImageUpload}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => setShowCameraModal(true)}
                  className={`flex items-center justify-center bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl py-3 px-3 text-blue-700 transition-colors ${
                    uploadingImage ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <Camera className="w-4 h-4 flex-shrink-0" />
                  <span className="ml-1.5 text-xs font-bold truncate">
                    {instructionUrl ? "Retake Photo" : "Take Photo"}
                  </span>
                </button>
              )}

              <label
                className={`flex items-center justify-center bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl py-3 px-3 cursor-pointer text-slate-600 transition-colors ${
                  uploadingImage ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                <Upload className="w-4 h-4 flex-shrink-0" />
                <span className="ml-1.5 text-xs font-bold truncate">
                  {uploadingImage
                    ? "Compressing..."
                    : instructionUrl
                      ? "Replace File"
                      : "Upload Image"}
                </span>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={handleImageUpload}
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || modalities.length === 0}
            className="w-full py-3.5 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-500/30 disabled:opacity-40"
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Create Drill"}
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
              {drill.archivedAt === null ? (
                <>
                  <Archive className="w-4 h-4" />
                  Archive Drill (Preserves History)
                </>
              ) : (
                <>
                  <ArchiveRestore className="w-4 h-4 text-emerald-600" />
                  Restore Drill to Active Library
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
                  ? `Confirm Delete (Wipes ${sessionCount} sessions)`
                  : "Confirm Permanent Delete"
                : "Delete Permanently"}
            </button>
            {confirmDelete && sessionCount > 0 && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 text-center">
                Tip: Use Archive instead so your {sessionCount} recorded
                sessions stay intact in Analytics.
              </p>
            )}
          </div>
        )}
        </div>
      </div>

      {showCameraModal && (
        <CameraCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setShowCameraModal(false)}
          onFallbackUpload={() => {
            setShowCameraModal(false);
            uploadInputRef.current?.click();
          }}
        />
      )}
    </>
  );
}
