import { useState } from "react";
import { Image as ImageIcon, Pencil, Target, Upload, X } from "lucide-react";
import type {
  Difficulty,
  DrillSummary,
  EvaluationType,
  Skill,
} from "../types.ts";
import {
  getDrillInstructionImage,
  updateDrill,
} from "../db/repository.ts";

interface SkillListViewProps {
  skills: Skill[];
  onSkillsUpdated: () => Promise<void> | void;
}

interface EditingDrillState {
  id: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  instructionUrl: string | null;
  imageLoaded: boolean;
}

export function SkillListView({ skills, onSkillsUpdated }: SkillListViewProps) {
  const [editingDrill, setEditingDrill] = useState<EditingDrillState | null>(
    null
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState<{
    name: string;
    url: string;
  } | null>(null);

  async function openEditModal(drill: DrillSummary) {
    setEditingDrill({
      id: drill.id,
      name: drill.name,
      description: drill.description,
      difficulty: drill.difficulty,
      evaluationType: drill.evaluationType,
      targetValue: drill.targetValue,
      attemptsPerSet: drill.attemptsPerSet,
      instructionUrl: null,
      imageLoaded: !drill.hasInstructionImage,
    });

    if (drill.hasInstructionImage) {
      try {
        const url = await getDrillInstructionImage(drill.id);
        setEditingDrill((prev) =>
          prev && prev.id === drill.id
            ? { ...prev, instructionUrl: url, imageLoaded: true }
            : prev
        );
      } catch {
        setEditingDrill((prev) =>
          prev && prev.id === drill.id ? { ...prev, imageLoaded: true } : prev
        );
      }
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

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editingDrill) return;

    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_DIM = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_DIM) {
            height *= MAX_DIM / width;
            width = MAX_DIM;
          }
        } else if (height > MAX_DIM) {
          width *= MAX_DIM / height;
          height = MAX_DIM;
        }
        canvas.width = Math.round(width);
        canvas.height = Math.round(height);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        setEditingDrill((prev) =>
          prev ? { ...prev, instructionUrl: dataUrl, imageLoaded: true } : prev
        );
        setUploadingImage(false);
      };
      img.onerror = () => {
        setUploadingImage(false);
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = () => setUploadingImage(false);
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDrill || !editingDrill.name.trim()) return;

    setSaving(true);
    try {
      await updateDrill({
        id: editingDrill.id,
        name: editingDrill.name,
        description: editingDrill.description,
        difficulty: editingDrill.difficulty,
        evaluationType: editingDrill.evaluationType,
        targetValue: Number.isFinite(editingDrill.targetValue)
          ? editingDrill.targetValue
          : 0,
        attemptsPerSet:
          editingDrill.evaluationType === "success_rate"
            ? editingDrill.attemptsPerSet ?? 10
            : null,
        instructionUrl: editingDrill.imageLoaded
          ? editingDrill.instructionUrl
          : undefined,
      });
      setEditingDrill(null);
      await onSkillsUpdated();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 p-6 pb-28 overflow-y-auto animate-fade-in">
      <div className="flex justify-between items-end mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Skills Library</h1>
          <p className="text-sm text-slate-500">
            Browse and edit your local training syllabus.
          </p>
        </div>
      </div>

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

      {editingDrill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm max-h-[90vh] overflow-y-auto shadow-2xl animate-pop-in">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-slate-900">Edit Drill</h2>
              <button
                type="button"
                onClick={() => setEditingDrill(null)}
                className="p-2 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"
                aria-label="Close edit dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={editingDrill.name}
                  onChange={(e) =>
                    setEditingDrill({ ...editingDrill, name: e.target.value })
                  }
                  className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Description
                </label>
                <textarea
                  value={editingDrill.description}
                  onChange={(e) =>
                    setEditingDrill({
                      ...editingDrill,
                      description: e.target.value,
                    })
                  }
                  className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Difficulty
                  </label>
                  <select
                    value={editingDrill.difficulty}
                    onChange={(e) =>
                      setEditingDrill({
                        ...editingDrill,
                        difficulty: e.target.value as Difficulty,
                      })
                    }
                    className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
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
                    value={editingDrill.evaluationType}
                    onChange={(e) =>
                      setEditingDrill({
                        ...editingDrill,
                        evaluationType: e.target.value as EvaluationType,
                      })
                    }
                    className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
                  >
                    <option value="success_rate">Success Rate</option>
                    <option value="streak">Streak</option>
                    <option value="high_score">High Score</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {editingDrill.evaluationType === "success_rate" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Attempts
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={editingDrill.attemptsPerSet ?? 10}
                      onChange={(e) =>
                        setEditingDrill({
                          ...editingDrill,
                          attemptsPerSet: parseInt(e.target.value, 10) || 1,
                        })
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
                    type="number"
                    min={1}
                    value={editingDrill.targetValue}
                    onChange={(e) =>
                      setEditingDrill({
                        ...editingDrill,
                        targetValue: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Instruction Diagram (Stored Locally)
                </label>
                {editingDrill.instructionUrl && (
                  <div className="mb-2 relative">
                    <img
                      src={editingDrill.instructionUrl}
                      alt="Diagram preview"
                      className="w-full max-h-36 object-contain rounded-xl border border-slate-200 bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDrill({
                          ...editingDrill,
                          instructionUrl: null,
                          imageLoaded: true,
                        })
                      }
                      className="absolute top-2 right-2 bg-slate-900/75 text-white p-1 rounded-full"
                      aria-label="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <label
                  className={`w-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl py-3 px-4 cursor-pointer text-slate-600 transition-colors ${
                    uploadingImage ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span className="ml-2 text-xs font-bold">
                    {uploadingImage
                      ? "Compressing..."
                      : editingDrill.instructionUrl
                        ? "Replace Image"
                        : "Upload Local Image"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={handleImageUpload}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold mt-2 shadow-lg shadow-blue-500/30 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      )}

      {skills.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-8 text-center text-slate-500 space-y-2">
          <Target className="w-10 h-10 mx-auto text-slate-300" />
          <p className="font-semibold text-slate-700">
            No skills or drills stored yet
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Your local database is initialized and clean. Drill creation and
            custom-format import will be added in the next phase.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {skills.map((skill) => (
            <div key={skill.id} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{skill.icon}</span>
                <h3 className="font-bold text-slate-900 underline decoration-blue-500/30 decoration-4 underline-offset-4 flex-1">
                  {skill.name}
                </h3>
                <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-full whitespace-nowrap">
                  Priority: {skill.priority}
                </span>
              </div>
              <div className="space-y-2">
                {skill.drills.map((drill) => (
                  <div
                    key={drill.id}
                    className="bg-white border border-slate-100 p-4 rounded-2xl shadow-sm text-left w-full"
                  >
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-sm text-slate-900">
                          {drill.name}
                        </h4>
                        {drill.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                            {drill.description}
                          </p>
                        )}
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
                          onClick={() => openEditModal(drill)}
                          className="p-1.5 bg-slate-50 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          aria-label={`Edit ${drill.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-4 text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                      <div className="flex items-center gap-1">
                        <Target className="w-3 h-3" /> Target:{" "}
                        {drill.targetValue}
                        {drill.evaluationType === "success_rate" &&
                        drill.attemptsPerSet
                          ? ` / ${drill.attemptsPerSet}`
                          : ""}{" "}
                        ({drill.evaluationType.replace("_", " ")})
                      </div>
                      {drill.hasInstructionImage && (
                        <button
                          type="button"
                          onClick={() => openImagePreview(drill)}
                          className="text-blue-500 hover:underline flex items-center gap-1"
                        >
                          <ImageIcon className="w-3 h-3" />
                          View Diagram
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
