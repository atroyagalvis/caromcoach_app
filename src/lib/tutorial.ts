export type TutorialTabKey =
  | "dashboard"
  | "training"
  | "skills"
  | "matches"
  | "stats";

export type TutorialStepId =
  | "welcome"
  | "skills"
  | "programs"
  | "training"
  | "matches-stats";

export interface TutorialStep {
  id: TutorialStepId;
  badge: string;
  title: string;
  subtitle: string;
  relatedTabs: TutorialTabKey[];
  highlights: Array<{
    title: string;
    detail: string;
  }>;
  tip: string;
}

export type TutorialDismissStatus = "completed" | "skipped";

export interface TutorialStorageState {
  version: number;
  status: TutorialDismissStatus;
  updatedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const TUTORIAL_STORAGE_KEY = "caromcoach.onboarding.tutorial";
export const TUTORIAL_VERSION = 1;

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: "welcome",
    badge: "Welcome",
    title: "Your Carom Billiards Coach",
    subtitle:
      "Structure your practice across Libre, 1 bande, 3 bandes, and Cadre — stored 100% locally and offline.",
    relatedTabs: ["dashboard", "training", "skills", "matches", "stats"],
    highlights: [
      {
        title: "Offline & Private",
        detail:
          "All skills, drill diagrams, training logs, and matches stay on your device with JSON backup anytime.",
      },
      {
        title: "Five Focused Tabs",
        detail:
          "Jump between Home, Train, Skills, Matches, and Stats from the bottom bar.",
      },
    ],
    tip: "You can reopen this guide anytime from the ? button in the Home header.",
  },
  {
    id: "skills",
    badge: "Skills & Drills",
    title: "Build or Import Your Syllabus",
    subtitle:
      "Group drills under prioritized skills and tag each drill with its discipline so recommendations stay relevant.",
    relatedTabs: ["skills"],
    highlights: [
      {
        title: "Flexible Evaluation Modes",
        detail:
          "Measure drills by Success Rate (e.g. 7/10), Streak, or High Score, and attach a diagram photo.",
      },
      {
        title: "Instant Syllabus Import",
        detail:
          "Have a CaromCoach JSON syllabus? Import skills, drills, and programs in seconds via Backup / Import.",
      },
    ],
    tip: "Every drill needs at least one discipline tag (like Libre or 3 bandes) to appear in Smart Coach.",
  },
  {
    id: "programs",
    badge: "Training Programs",
    title: "Focus by Discipline & Goals",
    subtitle:
      "Switch cleanly between training blocks — such as Libre fundamentals vs. 3 Bandes — without losing your library.",
    relatedTabs: ["dashboard", "skills"],
    highlights: [
      {
        title: "Custom Skill Priorities",
        detail:
          "Assign a subset of skills to a program, tune their priority weights, and set mastery targets.",
      },
      {
        title: "Trackable Objectives",
        detail:
          "Set weekly practice minutes, target match average, and high-run goals right on your Training Hub.",
      },
    ],
    tip: "Use the Program Switcher bar at the top of Home, Train, or Stats to scope the whole app.",
  },
  {
    id: "training",
    badge: "Smart Training",
    title: "Practice With Guided Feedback",
    subtitle:
      "Start from Smart Coach's Next Up suggestions on Home, or pick any skill in Train to run a multi-drill session.",
    relatedTabs: ["dashboard", "training"],
    highlights: [
      {
        title: "Live Timer & Diagram Zoom",
        detail:
          "Time each drill automatically, tap reference diagrams to zoom in, and chain drills inside one skill session.",
      },
      {
        title: "Error Cause Diagnostics",
        detail:
          "Tag misses as Technique, Conception, or Mental and jot quick notes so patterns show up in Stats.",
      },
    ],
    tip: "Smart Coach adapts after every drill — rotating Progression, Retry, New Drill, and Maintenance picks.",
  },
  {
    id: "matches-stats",
    badge: "Matches & Analytics",
    title: "Log Matches & Measure Progress",
    subtitle:
      "Connect your table practice to real match performance with detailed match logging and visual analytics.",
    relatedTabs: ["matches", "stats"],
    highlights: [
      {
        title: "Complete Match Log",
        detail:
          "Record Friendly or Competition matches with table size (2.8m / 3.1m), innings, points, high run, and opponent.",
      },
      {
        title: "Deep Analytics & Insights",
        detail:
          "Inspect your practice calendar, skill health matrix, error-cause breakdown, and rolling match averages.",
      },
    ],
    tip: "Ready to roll? Import a syllabus JSON or create your first skill below to unlock Smart Coach.",
  },
] as const;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readTutorialState(
  storage?: StorageLike | null
): TutorialStorageState | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TutorialStorageState> | null;
    if (
      !parsed ||
      typeof parsed.version !== "number" ||
      !Number.isFinite(parsed.version) ||
      (parsed.status !== "completed" && parsed.status !== "skipped") ||
      typeof parsed.updatedAt !== "number" ||
      !Number.isFinite(parsed.updatedAt)
    ) {
      return null;
    }
    return {
      version: parsed.version,
      status: parsed.status,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function shouldShowFirstTimeTutorial(
  storage?: StorageLike | null
): boolean {
  const state = readTutorialState(storage);
  if (!state) return true;
  return state.version < TUTORIAL_VERSION;
}

export function markTutorialSeen(
  status: TutorialDismissStatus,
  storage?: StorageLike | null,
  now: number = Date.now()
): TutorialStorageState {
  const next: TutorialStorageState = {
    version: TUTORIAL_VERSION,
    status,
    updatedAt: now,
  };
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
  return next;
}

export function resetTutorialState(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store || typeof store.removeItem !== "function") return;
  try {
    store.removeItem(TUTORIAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clampTutorialStep(
  index: number,
  totalSteps: number = TUTORIAL_STEPS.length
): number {
  if (totalSteps <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(totalSteps - 1, Math.trunc(index)));
}
