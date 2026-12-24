import {
  BarChart2,
  LayoutDashboard,
  Play,
  Swords,
  Target,
} from "lucide-react";

export type AppView = "dashboard" | "training" | "skills" | "matches" | "stats";

interface NavbarProps {
  active: AppView;
  onChange: (view: AppView) => void;
}

export function Navbar({ active, onChange }: NavbarProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-slate-100 px-6 pt-2 safe-bottom-nav max-w-md mx-auto z-30">
      <div className="flex justify-between items-center">
        <button
          type="button"
          onClick={() => onChange("dashboard")}
          className={`nav-item ${active === "dashboard" ? "active" : ""}`}
        >
          <LayoutDashboard className="w-6 h-6" />
          <span className="text-[10px] mt-1 font-medium">Home</span>
        </button>
        <button
          type="button"
          onClick={() => onChange("training")}
          className={`nav-item ${active === "training" ? "active" : ""}`}
        >
          <Play className="w-6 h-6" />
          <span className="text-[10px] mt-1 font-medium">Train</span>
        </button>
        <button
          type="button"
          onClick={() => onChange("skills")}
          className={`nav-item ${active === "skills" ? "active" : ""}`}
        >
          <Target className="w-6 h-6" />
          <span className="text-[10px] mt-1 font-medium">Skills</span>
        </button>
        <button
          type="button"
          onClick={() => onChange("matches")}
          className={`nav-item ${active === "matches" ? "active" : ""}`}
        >
          <Swords className="w-6 h-6" />
          <span className="text-[10px] mt-1 font-medium">Matches</span>
        </button>
        <button
          type="button"
          onClick={() => onChange("stats")}
          className={`nav-item ${active === "stats" ? "active" : ""}`}
        >
          <BarChart2 className="w-6 h-6" />
          <span className="text-[10px] mt-1 font-medium">Stats</span>
        </button>
      </div>
    </nav>
  );
}
