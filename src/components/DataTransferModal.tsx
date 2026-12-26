import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileJson,
  Upload,
  X,
} from "lucide-react";
import type {
  ExportBundleKind,
  MatchRecord,
  Skill,
  TrainingProgram,
  TrainingSession,
} from "../types.ts";
import {
  exportBundleData,
  importNormalizedBundle,
} from "../db/repository.ts";
import {
  formatExportFilename,
  parseAndValidateImport,
  serializeBundle,
} from "../lib/transfer.ts";
import { copyJsonToClipboard, saveJsonFile } from "../lib/fileTransfer.ts";

interface DataTransferModalProps {
  skills: Skill[];
  programs?: TrainingProgram[];
  sessions: TrainingSession[];
  matches: MatchRecord[];
  initialTab?: "export" | "import";
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

export function DataTransferModal({
  skills,
  programs = [],
  sessions,
  matches,
  initialTab = "export",
  onClose,
  onImported,
}: DataTransferModalProps) {
  const [tab, setTab] = useState<"export" | "import">(initialTab);
  const [includeImages, setIncludeImages] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Import state
  const [importSource, setImportSource] = useState<"file" | "paste">("file");
  const [rawJson, setRawJson] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [confirmReplace, setConfirmReplace] = useState(false);

  const parseResult = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseAndValidateImport(rawJson, skills, sessions, matches, programs);
  }, [rawJson, skills, sessions, matches, programs]);

  const totalDrills = useMemo(
    () => skills.reduce((sum, s) => sum + s.drills.length, 0),
    [skills]
  );

  async function handleExport(kind: ExportBundleKind, action: "save" | "copy") {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const bundle = await exportBundleData({
        kind,
        includeImages: kind === "full_backup" ? true : includeImages,
      });
      const jsonText = serializeBundle(bundle);
      if (action === "copy") {
        await copyJsonToClipboard(jsonText);
        setStatusMessage(
          `${kind === "full_backup" ? "Full backup" : "Syllabus"} JSON copied to clipboard.`
        );
      } else {
        const filename = formatExportFilename(kind);
        const saved = await saveJsonFile(filename, jsonText);
        setStatusMessage(`Saved to ${saved.locationLabel}`);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to export JSON."
      );
    } finally {
      setBusy(false);
    }
  }

  function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setRawJson(typeof ev.target?.result === "string" ? ev.target.result : "");
    };
    reader.onerror = () => {
      setErrorMessage("Could not read selected file.");
    };
    reader.readAsText(file);
  }

  async function handleRunImport() {
    if (!parseResult?.ok || !parseResult.bundle) return;
    if (importMode === "replace" && !confirmReplace) return;

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await importNormalizedBundle(parseResult.bundle, importMode);
      await onImported();
      const parts = [
        `${res.skillsUpserted} skills`,
        `${res.drillsUpserted} drills`,
      ];
      if (res.programsUpserted > 0) parts.push(`${res.programsUpserted} programs`);
      if (res.sessionsInserted > 0) parts.push(`${res.sessionsInserted} sessions`);
      if (res.matchesInserted > 0) parts.push(`${res.matchesInserted} matches`);
      const ignoredNote =
        parseResult.preview && parseResult.preview.ignoredDrills > 0
          ? ` (${parseResult.preview.ignoredDrills} drill(s) ignored due to missing modality)`
          : "";
      setStatusMessage(`Imported ${parts.join(", ")}${ignoredNote}.`);
      setRawJson("");
      setFileName(null);
      setConfirmReplace(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Import failed."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <FileJson className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Syllabus &amp; Backup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"
            aria-label="Close data transfer dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => {
              setTab("export");
              setErrorMessage(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition-colors ${
              tab === "export"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Export / Backup
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("import");
              setErrorMessage(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition-colors ${
              tab === "import"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Import / Restore
          </button>
        </div>

        {statusMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
            {errorMessage}
          </div>
        )}

        {tab === "export" ? (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Export Syllabus JSON
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {skills.length} skills · {totalDrills} drills
                  {programs.length > 0 ? ` · ${programs.length} programs` : ""}{" "}
                  — ideal for editing on PC or sharing between devices.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeImages}
                  onChange={(e) => setIncludeImages(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Include diagram images (uncheck for smaller, PC-editable JSON)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExport("syllabus", "save")}
                  className="py-2.5 px-3 bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save File
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExport("syllabus", "copy")}
                  className="py-2.5 px-3 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100 disabled:opacity-50"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  Copy JSON
                </button>
              </div>
            </div>

            <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3">
              <div>
                <h3 className="font-bold text-sm">Full Backup</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {skills.length} skills · {totalDrills} drills ·{" "}
                  {sessions.length} sessions · {matches.length} matches (with
                  diagrams). Keep a copy safe or transfer to another device.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExport("full_backup", "save")}
                  className="py-2.5 px-3 bg-emerald-500 text-slate-950 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save Backup
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExport("full_backup", "copy")}
                  className="py-2.5 px-3 bg-slate-800 border border-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-700 disabled:opacity-50"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  Copy Backup
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setImportSource("file")}
                className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${
                  importSource === "file"
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 text-slate-500"
                }`}
              >
                Choose .json File
              </button>
              <button
                type="button"
                onClick={() => setImportSource("paste")}
                className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${
                  importSource === "paste"
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 text-slate-500"
                }`}
              >
                Paste JSON
              </button>
            </div>

            {importSource === "file" ? (
              <label className="w-full flex flex-col items-center justify-center gap-1.5 py-5 px-4 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-2xl cursor-pointer text-slate-600 transition-colors">
                <Upload className="w-5 h-5 text-blue-600" />
                <span className="text-xs font-bold">
                  {fileName ? fileName : "Tap to pick a CaromCoach .json file"}
                </span>
                <span className="text-[11px] text-slate-400">
                  Accepts Syllabus or Full Backup JSON
                </span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleFilePicked}
                />
              </label>
            ) : (
              <textarea
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                rows={5}
                placeholder='{"schema": "caromcoach", "version": 1, "skills": [...]}'
                className="w-full border border-slate-200 rounded-xl p-3 text-xs font-mono focus:border-blue-500 outline-none"
              />
            )}

            {parseResult && !parseResult.ok && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-1">
                <div className="font-bold">Cannot import JSON:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {parseResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {parseResult?.ok && parseResult.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  Warnings ({parseResult.warnings.length})
                </div>
                <ul className="list-disc pl-4 space-y-0.5 max-h-28 overflow-y-auto">
                  {parseResult.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {parseResult?.ok && parseResult.preview && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Import Preview
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {parseResult.preview.kind === "full_backup"
                      ? "Full Backup"
                      : "Syllabus"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] font-bold uppercase">
                      Skills
                    </div>
                    <div className="font-bold text-slate-900">
                      +{parseResult.preview.newSkills} new ·{" "}
                      {parseResult.preview.updatedSkills} update
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] font-bold uppercase">
                      Drills
                    </div>
                    <div className="font-bold text-slate-900">
                      +{parseResult.preview.newDrills} new ·{" "}
                      {parseResult.preview.updatedDrills} update
                    </div>
                    {parseResult.preview.ignoredDrills > 0 && (
                      <div className="text-[10px] font-bold text-amber-600 mt-0.5">
                        {parseResult.preview.ignoredDrills} ignored (no modality)
                      </div>
                    )}
                  </div>
                  {(parseResult.preview.newPrograms > 0 ||
                    parseResult.preview.updatedPrograms > 0) && (
                    <div className="bg-white p-2.5 rounded-xl border border-slate-100 col-span-2">
                      <div className="text-slate-400 text-[10px] font-bold uppercase">
                        Training Programs
                      </div>
                      <div className="font-bold text-slate-900">
                        +{parseResult.preview.newPrograms} new ·{" "}
                        {parseResult.preview.updatedPrograms} update
                      </div>
                    </div>
                  )}
                  {parseResult.preview.kind === "full_backup" && (
                    <>
                      <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                        <div className="text-slate-400 text-[10px] font-bold uppercase">
                          Sessions
                        </div>
                        <div className="font-bold text-slate-900">
                          +{parseResult.preview.newSessions} new
                        </div>
                      </div>
                      <div className="bg-white p-2.5 rounded-xl border border-slate-100">
                        <div className="text-slate-400 text-[10px] font-bold uppercase">
                          Matches
                        </div>
                        <div className="font-bold text-slate-900">
                          +{parseResult.preview.newMatches} new
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("merge");
                        setConfirmReplace(false);
                      }}
                      className={`flex-1 py-2 rounded-lg font-bold border ${
                        importMode === "merge"
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      Merge (Safe)
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode("replace")}
                      className={`flex-1 py-2 rounded-lg font-bold border ${
                        importMode === "replace"
                          ? "bg-red-600 text-white border-red-600"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      Replace All
                    </button>
                  </div>

                  {importMode === "replace" && (
                    <label className="flex items-start gap-2 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmReplace}
                        onChange={(e) => setConfirmReplace(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        Replace my existing{" "}
                        {parseResult.preview.kind === "full_backup"
                          ? "skills, drills, sessions, and matches"
                          : "skills, drills, and their sessions"}{" "}
                        with this file.
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={
                      busy || (importMode === "replace" && !confirmReplace)
                    }
                    onClick={handleRunImport}
                    className="w-full py-3 bg-slate-900 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-40"
                  >
                    {busy ? "Importing..." : "Confirm Import"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
