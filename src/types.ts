export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export type EvaluationType = "success_rate" | "streak" | "high_score";

export interface DrillSummary {
  id: string;
  skillId: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  evaluationType: EvaluationType;
  targetValue: number;
  attemptsPerSet: number | null;
  hasInstructionImage: boolean;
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
  createdAt: number;
  drills: DrillSummary[];
}

export interface TrainingSession {
  id: string;
  skillId: string;
  drillId: string;
  durationSeconds: number;
  score: number;
  attempts: number | null;
  notes: string;
  timestamp: number;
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
