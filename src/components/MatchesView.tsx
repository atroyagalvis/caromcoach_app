import { useState } from "react";
import { Plus, Swords, Trash2, X } from "lucide-react";
import {
  GAME_MODALITIES,
  MATCH_OUTCOMES,
  MATCH_TYPES,
  type MatchOutcome,
  type MatchRecord,
  type MatchType,
} from "../types.ts";
import { addMatch, deleteMatch } from "../db/repository.ts";

interface MatchesViewProps {
  matches: MatchRecord[];
  onMatchesChanged: () => Promise<void> | void;
}

const MODALITIES = GAME_MODALITIES;
const TABLE_SIZES = ["2.8m", "3.1m"];
const LEVELS = ["Beginner", "Intermediate", "Advanced", "Pro"];

export function MatchesView({ matches, onMatchesChanged }: MatchesViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [limitCount, setLimitCount] = useState(20);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [advName, setAdvName] = useState("");
  const [advLevel, setAdvLevel] = useState("Intermediate");
  const [gameModality, setGameModality] = useState("Libre");
  const [tableSize, setTableSize] = useState("2.8m");
  const [setsPlayed, setSetsPlayed] = useState(1);
  const [points, setPoints] = useState(0);
  const [highRun, setHighRun] = useState(0);
  const [matchType, setMatchType] = useState<MatchType>("Friendly");
  const [outcome, setOutcome] = useState<MatchOutcome | null>(null);
  const [notes, setNotes] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!advName.trim()) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      await addMatch({
        gameModality,
        tableSize,
        adversaryName: advName,
        adversaryLevel: advLevel,
        setsPlayed,
        pointsScored: points,
        highRun,
        outcome,
        matchType,
        notes,
      });
      setAdvName("");
      setPoints(0);
      setHighRun(0);
      setSetsPlayed(1);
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
                Adversary Name
              </label>
              <input
                type="text"
                value={advName}
                onChange={(e) => setAdvName(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                placeholder="e.g. Jean Dupont"
              />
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

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Innings
                </label>
                <input
                  type="number"
                  min={1}
                  value={setsPlayed}
                  onChange={(e) => setSetsPlayed(Number(e.target.value) || 1)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  Points
                </label>
                <input
                  type="number"
                  min={0}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value) || 0)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">
                  High Run
                </label>
                <input
                  type="number"
                  min={0}
                  value={highRun}
                  onChange={(e) => setHighRun(Number(e.target.value) || 0)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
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
