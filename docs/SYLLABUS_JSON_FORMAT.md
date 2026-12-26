# CaromCoach Syllabus JSON Format Guide

Use this guide to author a CaromCoach training syllabus manually on your PC, edit an exported syllabus, or provide as a specification to another AI chat session so it generates valid, ready-to-import JSON.

---

## Quick Start: Minimal Valid Example

When authoring by hand (or generating with an AI), you can omit `id`, `description`, `icon`, `priority`, `archivedAt`, and `instructionUrl`. The only **strictly required** fields are:
- Root `skills` array
- Each skill's `name`
- Each drill's `name` and **`modalities`** (at least 1 modality tag)

```json
{
  "schema": "caromcoach",
  "version": 1,
  "kind": "syllabus",
  "skills": [
    {
      "name": "Rappel long",
      "icon": "🎱",
      "priority": 20,
      "modalities": ["Libre", "Cadre 47/2"],
      "drills": [
        {
          "name": "Corner 3-cushion return",
          "description": "Return ball 2 within 30 cm of the top corner after 3 cushions.",
          "difficulty": "Intermediate",
          "evaluationType": "success_rate",
          "targetValue": 7,
          "attemptsPerSet": 10,
          "modalities": ["Libre", "Cadre 47/2"]
        }
      ]
    }
  ]
}
```

---

## Complete Field Reference

### 1. Root Object

| Field | Type | Required | Default | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `schema` | `"caromcoach"` | Recommended | — | If provided, must equal `"caromcoach"`. |
| `version` | `1` | Recommended | — | If provided, must equal `1`. |
| `kind` | `"syllabus"` \| `"full_backup"` | Recommended | `"syllabus"` | Use `"syllabus"` when authoring skills & drills. |
| `exportedAt` | `string` (ISO-8601) | No | — | Informational timestamp; ignored on import. |
| `skills` | `Skill[]` | **Yes** | — | Array of skill objects. |
| `programs` | `Program[]` | No | `[]` | Optional array of discipline-specific Training Programs grouping skills, per-program priorities, and objectives. |

---

### 2. Skill Object (`skills[]`)

| Field | Type | Required | Default | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `name` | `string` | **Yes** | — | Non-empty skill name. Used for matching during **Merge** import (case-insensitive) if `id` is omitted. |
| `id` | `string` | No | Auto-generated | Optional stable ID (e.g. `"skl_rappel_long"`). Omit for new skills; keep when editing an exported file so renaming updates in place. |
| `description` | `string` | No | `""` | Technical focus or coaching cues. |
| `icon` | `string` | No | `"🎯"` | Single emoji shown on skill cards (e.g. `"🎱"`, `"📐"`, `"🔥"`, `"🧭"`, `"⚡"`, `"🏆"`). |
| `priority` | `integer >= 1` | No | `10` | Relative importance for the offline recommendation engine (higher = recommended more often, e.g. `5` low, `10` normal, `20` high). |
| `modalities` | `string[]` | No | `[]` | Optional default carom modalities for the skill (used for filtering & pre-filling new in-app drills). **Does not substitute for drill-level `modalities`.** |
| `archivedAt` | `number \| null` | No | `null` | Unix timestamp in ms if archived, or `null` for active. |
| `drills` | `Drill[]` | No | `[]` | Array of drills belonging to this skill. |

---

### 3. Drill Object (`skills[].drills[]`)

| Field | Type | Required | Default | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `name` | `string` | **Yes** | — | Non-empty drill name. Used for matching within the skill during **Merge** import (case-insensitive) if `id` is omitted. |
| `modalities` | `string[]` | **Yes (Mandatory)** | — | **Must contain at least 1 non-empty string.** Standard values: `"Libre"`, `"1 bande"`, `"3 bandes"`, `"Cadre 42/2"`, `"Cadre 47/2"`. **Any drill missing `modalities` (or with `[]`) is ignored with a warning on import.** |
| `description` | `string` | No | `""` | Ball positions, stroke cues, and success criteria. |
| `difficulty` | enum | No | `"Intermediate"` | Exact case-sensitive value: `"Beginner"`, `"Intermediate"`, or `"Advanced"`. |
| `evaluationType` | enum | No | `"success_rate"` | Exact value: `"success_rate"`, `"streak"`, or `"high_score"` (see below). |
| `targetValue` | `integer >= 1` | No | `10` | Target used by the recommendation mastery heuristic. |
| `attemptsPerSet` | `integer >= 1 \| null` | No | `max(10, targetValue)` or `null` | Used **only** when `evaluationType` is `"success_rate"`. Automatically set to `null` for `"streak"` and `"high_score"`. |
| `id` | `string` | No | Auto-generated | Optional stable ID. Omit when authoring fresh drills. |
| `instructionUrl` | `string \| null` | No | *(preserved)* | Optional Base64 image data URL (`"data:image/jpeg;base64,..."`). **Omit this key entirely** when authoring text-only files so existing diagrams uploaded on your phone are preserved during Merge import. |
| `archivedAt` | `number \| null` | No | `null` | Unix timestamp in ms if archived, or `null` for active. |

---

### Evaluation Types Explained

| `evaluationType` | How it is scored in the app | Example `targetValue` & `attemptsPerSet` |
| :--- | :--- | :--- |
| `"success_rate"` | Tap **Success** or **Missed** for each repetition; mastery = `(score / attempts) / (targetValue / attemptsPerSet)`. | `targetValue: 7`, `attemptsPerSet: 10` (aim for 70%) |
| `"streak"` | Increment/decrement consecutive successes; mastery = `score / targetValue`. | `targetValue: 10`, `attemptsPerSet: null` |
| `"high_score"` | Record best point run / total score; mastery = `score / targetValue`. | `targetValue: 50`, `attemptsPerSet: null` |

---

### Standard Modality Tags

Use these exact strings so drill filters match the app's Match Log modalities:
- `"Libre"`
- `"1 bande"`
- `"3 bandes"`
- `"Cadre 42/2"`
- `"Cadre 47/2"`

A drill that applies to multiple disciplines can list all of them, e.g. `["Libre", "Cadre 42/2", "Cadre 47/2"]`.

---

## Full Multi-Skill Example (All 3 Evaluation Types)

```json
{
  "schema": "caromcoach",
  "version": 1,
  "kind": "syllabus",
  "skills": [
    {
      "name": "Prises d'américaine",
      "icon": "🎯",
      "priority": 25,
      "modalities": ["Libre", "Cadre 47/2"],
      "description": "Gathering the balls onto the rail to start an American rail nurse.",
      "drills": [
        {
          "name": "Rail gather from corner",
          "description": "Object ball 1 on short rail, ball 2 two diamonds along long rail. Gather within 25 cm.",
          "difficulty": "Beginner",
          "evaluationType": "success_rate",
          "targetValue": 8,
          "attemptsPerSet": 10,
          "modalities": ["Libre", "Cadre 47/2"]
        },
        {
          "name": "American rail nurse run",
          "description": "Maintain the American rail nurse down the long rail and round the corner.",
          "difficulty": "Advanced",
          "evaluationType": "high_score",
          "targetValue": 40,
          "modalities": ["Libre"]
        }
      ]
    },
    {
      "name": "3 bandes — Naturels",
      "icon": "📐",
      "priority": 20,
      "modalities": ["3 bandes"],
      "description": "Standard natural angle three-cushion shots using diamond references.",
      "drills": [
        {
          "name": "Corner-to-corner natural (50-30-20)",
          "description": "Play natural running English from the 50 diamond to hit the 3rd rail cleanly.",
          "difficulty": "Intermediate",
          "evaluationType": "success_rate",
          "targetValue": 6,
          "attemptsPerSet": 10,
          "modalities": ["3 bandes"]
        },
        {
          "name": "Consecutive natural angles",
          "description": "Score natural 3-cushion angles in a row from alternating corners.",
          "difficulty": "Advanced",
          "evaluationType": "streak",
          "targetValue": 5,
          "modalities": ["3 bandes"]
        }
      ]
    },
    {
      "name": "1 bande — Rappels",
      "icon": "⚡",
      "priority": 15,
      "modalities": ["1 bande"],
      "description": "Controlled one-cushion return and position shots.",
      "drills": [
        {
          "name": "Short-rail cushion-first gather",
          "description": "Hit the short rail first and finish with cue ball and ball 2 grouped.",
          "difficulty": "Intermediate",
          "evaluationType": "success_rate",
          "targetValue": 7,
          "attemptsPerSet": 10,
          "modalities": ["1 bande"]
        }
      ]
    }
  ]
}
```

---

## Validation Rules (Errors vs. Warnings)

### Hard Errors (block import until fixed)
- Invalid JSON syntax or root value is not an object.
- `schema` is set to something other than `"caromcoach"`, or `version` is not `1`.
- Missing `"skills"` array.
- Any skill or drill is missing a non-empty `"name"`.
- Invalid `difficulty` (must be `"Beginner"`, `"Intermediate"`, or `"Advanced"`).
- Invalid `evaluationType` (must be `"success_rate"`, `"streak"`, or `"high_score"`).

### Warnings (drill is skipped, rest of file still imports)
- **Missing or empty `modalities` on a drill**: CaromCoach lists the drill name in the Import Preview warnings and **ignores that drill** while importing all valid drills.

---

## Merge vs. Replace Import Behavior

1. **Merge (Recommended default)**
   - Matches existing skills by `id` first, then by case-insensitive `name`.
   - Matches existing drills within that skill by `id` first, then by case-insensitive `name`.
   - Updates matched records and inserts new ones without touching your training sessions or matches.
   - **Diagram safety**: If you omit `"instructionUrl"` in your JSON, existing diagram images stored on your phone are **kept intact**. (Only passing `"instructionUrl": null` removes an image.)
2. **Replace All**
   - Replaces all existing local skills and drills (and their training sessions). Requires explicit confirmation. Use mainly when restoring a `"full_backup"` file on a fresh device.

---

## How to Import Into CaromCoach

1. Open CaromCoach on your phone or PC.
2. Go to the **Skills** tab (or **Home**) and tap the **JSON icon** in the top-right header.
3. Switch to the **Import / Restore** tab.
4. Either pick your `.json` file (**Choose .json File**) or paste the JSON text (**Paste JSON**).
5. Check the **Import Preview** (and any warnings about ignored drills), keep **Merge (Safe)** selected, and tap **Confirm Import**.

---

## Copy-Paste Prompt for Another AI Chat Session

You can paste this prompt along with your notes, training book outline, or list of exercises into another chat session to generate a valid CaromCoach syllabus JSON:

> Generate a valid CaromCoach v1 Syllabus JSON file following these exact rules:
> - Root object: `{ "schema": "caromcoach", "version": 1, "kind": "syllabus", "skills": [...] }`.
> - Each skill has: `name` (required), `icon` (single emoji), `priority` (integer 5–30, higher = higher priority), `description`, `modalities` (array), and `drills` (array).
> - Each drill has:
>   - `name` (required, non-empty)
>   - `description` (clear setup & success criteria)
>   - `difficulty`: one of `"Beginner"`, `"Intermediate"`, `"Advanced"`
>   - `evaluationType`: one of `"success_rate"`, `"streak"`, `"high_score"`
>   - `targetValue`: positive integer
>   - `attemptsPerSet`: positive integer when `evaluationType` is `"success_rate"` (omit for `"streak"` / `"high_score"`)
>   - `modalities`: **MANDATORY non-empty array** using exact names from `["Libre", "1 bande", "3 bandes", "Cadre 42/2", "Cadre 47/2"]`. Never leave `modalities` empty on a drill.
> - Omit `id`, `instructionUrl`, and `archivedAt`.
> - Output ONLY valid JSON inside a single `json` code block.
>
> Here are the carom skills and drills I want to include:
> [PASTE YOUR NOTES / DRILL IDEAS HERE]
