import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Swords, Trash2, UserPlus, X } from "lucide-react";
import {
  GAME_MODALITIES,
  MATCH_OUTCOMES,
  MATCH_TYPES,
  type MatchOutcome,
  type MatchRecord,
  type MatchType,
} from "../types.ts";
import { addMatch, deleteMatch } from "../db/repository.ts";
import {
  extractPastAdversaries,
  resolveAdversaryName,
  sanitizeUnsignedIntInput,
  validateMatchNumericInputs,
} from "../lib/matches.ts";

interface MatchesViewProps {
  matches: MatchRecord[];
  defaultModality?: string | null;
  onMatchesChanged: () => Promise<void> | void;
}

const MODALITIES = GAME_MODALITIES;
const TABLE_SIZES = ["2.8m", "3.1m"];
const LEVELS = ["Beginner", "Intermediate", "Advanced", "Pro"];
const NEW_ADVERSARY_OPTION = "__new__";

export function MatchesView({
  matches,
  defaultModality = null,
  onMatchesChanged,
}: MatchesViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [limitCount, setLimitCount] = useState(20);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pastAdversaries = useMemo(
    () => extractPastAdversaries(matches),
    [matches]
  );

  const [adversarySelection, setAdversarySelection] = useState<string>("");
  const [newAdvName, setNewAdvName] = useState("");
  const [advLevel, setAdvLevel] = useState("Intermediate");
  const [gameModality, setGameModality] = useState(
    defaultModality && (MODALITIES as readonly string[]).includes(defaultModality)
      ? defaultModality
      : "Libre"
  );

  useEffect(() => {
    if (
      !showAdd &&
      defaultModality &&
      (MODALITIES as readonly string[]).includes(defaultModality)
    ) {
      setGameModality(defaultModality);
    }
  }, [defaultModality, showAdd]);
  const [tableSize, setTableSize] = useState("2.8m");
  const [inningsInput, setInningsInput] = useState("");
  const [pointsInput, setPointsInput] = useState("");
  const [highRunInput, setHighRunInput] = useState("");
  const [matchType, setMatchType] = useState<MatchType>("Friendly");
  const [outcome, setOutcome] = useState<MatchOutcome | null>(null);
  const [notes, setNotes] = useState("");

  const isEnteringNewAdversary =
    pastAdversaries.length === 0 ||
    adversarySelection === NEW_ADVERSARY_OPTION;

  const parsedPointsPreview = pointsInput
    ? Number.parseInt(pointsInput, 10)
    : 0;
  const parsedHighRunPreview = highRunInput
    ? Number.parseInt(highRunInput, 10)
    : 0;
  const showHighRunWarning =
    highRunInput !== "" &&
    pointsInput !== "" &&
    parsedHighRunPreview > parsedPointsPreview;

  function handleAdversarySelectChange(value: string) {
    setAdversarySelection(value);
    setErrorMessage(null);
    if (value && value !== NEW_ADVERSARY_OPTION) {
      const matched = pastAdversaries.find((a) => a.name === value);
      if (matched) {
        setAdvLevel(matched.lastLevel);
      }
      setNewAdvName("");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const rawAdversary = isEnteringNewAdversary
      ? newAdvName
      : adversarySelection;
    const resolvedName = resolveAdversaryName(rawAdversary, pastAdversaries);
    if (!resolvedName) {
      setErrorMessage("Please select an adversary or enter a new name.");
      return;
    }

    const numericValidation = validateMatchNumericInputs({
      inningsInput,
      pointsInput,
      highRunInput,
    });
    if (!numericValidation.ok) {
      setErrorMessage(numericValidation.error ?? "Invalid match scores.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      await addMatch({
        gameModality,
        tableSize,
        adversaryName: resolvedName,
        adversaryLevel: advLevel,
        setsPlayed: numericValidation.innings,
        pointsScored: numericValidation.points,
        highRun: numericValidation.highRun,
        outcome,
        matchType,
        notes,
      });
      setAdversarySelection("");
      setNewAdvName("");
      setInningsInput("");
      setPointsInput("");
      setHighRunInput("");
      setOutcome(null);
      setMatchType("Friendly");
      setNotes("");
      setShowAdd(false);
      await onMatchesChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save match."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteMatch(id);
      await onMatchesChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete match."
      );
    }
  }

  const displayedMatches = matches.slice(0, limitCount);

  return (
    <div className="flex-1 p-6 pb-28 overflow-y-auto bg-slate-50 animate-fade-in">
      <header className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Match Log</h1>
          <p className="text-sm text-slate-500">
            Track your match results and performance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform"
          aria-label={showAdd ? "Close match form" : "Add match"}
        >
          {showAdd ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </header>

      {errorMessage && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
          {errorMessage}
        </div>
      )}

      {showAdd && (
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-6 animate-pop-in">
          <h3 className="font-bold text-slate-900 mb-4">Log Match</h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Modality
                </label>
                <select
                  value={gameModality}
                  onChange={(e) => setGameModality(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  {MODALITIES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Table Size
                </label>
                <select
                  value={tableSize}
                  onChange={(e) => setTableSize(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  {TABLE_SIZES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                Adversary
              </label>
              {pastAdversaries.length > 0 && (
                <select
                  value={adversarySelection}
                  onChange={(e) => handleAdversarySelectChange(e.target.value)}
                  required={!isEnteringNewAdversary}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">Select a past adversary...</option>
                  <optgroup label="Past Adversaries">
                    {pastAdversaries.map((adv) => (
                      <option key={adv.name} value={adv.name}>
                        {adv.name} ({adv.lastLevel} · {adv.matchCount}{" "}
                        {adv.matchCount === 1 ? "match" : "matches"})
                      </option>
                    ))}
                  </optgroup>
                  <option value={NEW_ADVERSARY_OPTION}>
                    + New adversary...
                  </option>
                </select>
              )}

              {isEnteringNewAdversary && (
                <div
                  className={
                    pastAdversaries.length > 0 ? "mt-2 relative" : "relative"
                  }
                >
                  {pastAdversaries.length > 0 && (
                    <UserPlus className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                  <input
                    type="text"
                    value={newAdvName}
                    onChange={(e) => setNewAdvName(e.target.value)}
                    required
                    autoFocus={pastAdversaries.length > 0}
                    className={`w-full bg-slate-50 border border-slate-200 rounded-xl py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                      pastAdversaries.length > 0 ? "pl-10 pr-4" : "px-4"
                    }`}
                    placeholder="Enter new adversary name (e.g. Jean Dupont)"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                Opponent Level
              </label>
              <select
                value={advLevel}
                onChange={(e) => setAdvLevel(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                {LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                    Innings *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    placeholder="e.g. 20"
                    value={inningsInput}
                    onChange={(e) =>
                      setInningsInput(sanitizeUnsignedIntInput(e.target.value))
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                    Points
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={pointsInput}
                    onChange={(e) =>
                      setPointsInput(sanitizeUnsignedIntInput(e.target.value))
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                    High Run
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="0"
                    value={highRunInput}
                    onChange={(e) =>
                      setHighRunInput(sanitizeUnsignedIntInput(e.target.value))
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
              {showHighRunWarning && (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>
                    High run ({parsedHighRunPreview}) is greater than total
                    points ({parsedPointsPreview}).
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Match Type
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {MATCH_TYPES.map((mt) => (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => setMatchType(mt)}
                      className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                        matchType === mt
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      {mt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Outcome (opt.)
                </label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
                  {MATCH_OUTCOMES.map((out) => (
                    <button
                      key={out}
                      type="button"
                      onClick={() =>
                        setOutcome((prev) => (prev === out ? null : out))
                      }
                      className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                        outcome === out
                          ? out === "Win"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : out === "Loss"
                              ? "bg-rose-600 text-white shadow-sm"
                              : "bg-slate-700 text-white shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      {out}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                Notes (optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Table speed, key takeaways..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-slate-900 text-white font-bold py-4 rounded-xl shadow-lg active:scale-95 transition-transform disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Match"}
            </button>
          </form>
        </div>
      )}

      <div className="space-y-4">
        {displayedMatches.map((m) => {
          const avg =
            m.setsPlayed > 0 ? (m.pointsScored / m.setsPlayed).toFixed(2) : "0.00";
          return (
            <div
              key={m.id}
              className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm"
            >
              <div className="flex justify-between items-start mb-3 gap-2">
                <div className="min-w-0">
                  <h4 className="font-bold text-lg text-slate-800 truncate">
                    vs {m.adversaryName}
                  </h4>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {m.outcome && (
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          m.outcome === "Win"
                            ? "bg-emerald-50 text-emerald-700"
                            : m.outcome === "Loss"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {m.outcome}
                      </span>
                    )}
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        m.matchType === "Competition"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {m.matchType || "Friendly"}
                    </span>
                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                      {m.adversaryLevel}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      {m.gameModality || "Libre"}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      {m.tableSize || "2.8m"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-slate-400 font-medium">
                    {new Date(m.timestamp).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    aria-label={`Delete match vs ${m.adversaryName}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 border-t border-slate-50 pt-3 mt-2">
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Points
                  </div>
                  <div className="font-bold text-base text-slate-900">
                    {m.pointsScored}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Innings
                  </div>
                  <div className="font-bold text-base text-slate-900">
                    {m.setsPlayed}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    Avg
                  </div>
                  <div className="font-bold text-base text-blue-600">{avg}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    High Run
                  </div>
                  <div className="font-bold text-base text-emerald-600">
                    {m.highRun}
                  </div>
                </div>
              </div>
              {m.notes && (
                <div className="mt-3 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl italic border border-slate-100">
                  "{m.notes}"
                </div>
              )}
            </div>
          );
        })}

        {matches.length === 0 && !showAdd && (
          <div className="text-center p-8 text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
            <Swords className="w-12 h-12 mx-auto mb-3 opacity-25" />
            <p className="text-sm">No matches recorded yet.</p>
          </div>
        )}

        {matches.length > limitCount && (
          <button
            type="button"
            onClick={() => setLimitCount((c) => c + 20)}
            className="w-full py-3 text-sm font-bold text-slate-600 bg-white border border-slate-200 rounded-xl shadow-sm hover:bg-slate-50 transition-colors"
          >
            Load More ({matches.length - limitCount} remaining)
          </button>
        )}
      </div>
    </div>
  );
}
