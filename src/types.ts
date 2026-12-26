export const GAME_MODALITIES = [
  "Libre",
  "1 bande",
  "3 bandes",
  "Cadre 42/2",
  "Cadre 47/2",
] as const;

export type GameModality = (typeof GAME_MODALITIES)[number];

export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export type EvaluationType = "success_rate" | "streak" | "high_score";

export const ERROR_CAUSES = ["Technique", "Conception", "Mental"] as const;
export type ErrorCause = (typeof ERROR_CAUSES)[number];

export const MATCH_OUTCOMES = ["Win", "Loss", "Draw"] as const;
export type MatchOutcome = (typeof MATCH_OUTCOMES)[number];

export const MATCH_TYPES = ["Friendly", "Competition"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export interface DrillSummary {
  id: string;
  skillId: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  modalities: string[];
  hasInstructionImage: boolean;
  archivedAt: number | null;
  createdAt: number;
}

export interface Drill extends DrillSummary {
  instructionUrl: string | null;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  icon: string;
  priority: number;
  modalities: string[];
  archivedAt: number | null;
  createdAt: number;
  drills: DrillSummary[];
}

export interface TrainingSession {
  id: string;
  skillId: string;
  drillId: string;
  sessionGroupId?: string | null;
  durationSeconds: number;
  score: number;
  attempts: number | null;
  errorCauses: ErrorCause[];
  notes: string;
  timestamp: number;
}

export interface ActiveSkillSession {
  groupId: string;
  skillId: string;
  startedAt: number;
  completedLogs: TrainingSession[];
}

export interface MatchRecord {
  id: string;
  gameModality: string;
  tableSize: string;
  adversaryName: string;
  adversaryLevel: string;
  setsPlayed: number;
  pointsScored: number;
  highRun: number;
  outcome: MatchOutcome | null;
  matchType: MatchType;
  notes: string;
  timestamp: number;
}

export type RecommendationTag =
  | "progression"
  | "retry"
  | "explore"
  | "maintenance";

export interface DrillRecommendation {
  drillId: string;
  skillId: string;
  drillName: string;
  skillName: string;
  skillIcon: string;
  durationMinutes: number;
  reason: string;
  tag: RecommendationTag;
  score: number;
}

export interface ExportDrill {
  id?: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  modalities: string[];
  instructionUrl?: string | null;
  archivedAt?: number | null;
  createdAt?: number;
}

export interface ExportSkill {
  id?: string;
  name: string;
  description: string;
  icon: string;
  priority: number;
  modalities: string[];
  archivedAt?: number | null;
  createdAt?: number;
  drills: ExportDrill[];
}

export interface ProgramSkillAssignment {
  skillId: string;
  priority: number;
  targetMasteryPct: number | null;
  sortOrder: number;
}

export interface TrainingProgram {
  id: string;
  name: string;
  discipline: string | null;
  description: string;
  goalNotes: string;
  weeklyMinutesTarget: number | null;
  targetMatchAverage: number | null;
  targetHighRun: number | null;
  isActive: boolean;
  archivedAt: number | null;
  createdAt: number;
  skills: ProgramSkillAssignment[];
}

export interface ExportProgramSkill {
  skillId?: string;
  skillName?: string;
  priority: number;
  targetMasteryPct?: number | null;
  sortOrder?: number;
}

export interface ExportProgram {
  id?: string;
  name: string;
  discipline: string | null;
  description: string;
  goalNotes: string;
  weeklyMinutesTarget: number | null;
  targetMatchAverage: number | null;
  targetHighRun: number | null;
  isActive?: boolean;
  archivedAt?: number | null;
  createdAt?: number;
  skills: ExportProgramSkill[];
}

export type ExportBundleKind = "syllabus" | "full_backup";

export interface CaromExportBundle {
  schema: "caromcoach";
  version: 1;
  kind: ExportBundleKind;
  exportedAt: string;
  skills: ExportSkill[];
  programs?: ExportProgram[];
  sessions?: TrainingSession[];
  matches?: MatchRecord[];
}
