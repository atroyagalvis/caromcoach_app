import { BaseDirectory, writeTextFile } from "@tauri-apps/plugin-fs";

export interface SaveFileResult {
  locationLabel: string;
}

/**
 * Saves a JSON string to a local file across Windows & Android Tauri builds,
 * with a clean fallback chain: Downloads -> Documents -> AppLocalData -> Browser download.
 */
export async function saveJsonFile(
  filename: string,
  jsonContent: string
): Promise<SaveFileResult> {
  const targets: Array<{ dir: BaseDirectory; label: string }> = [
    { dir: BaseDirectory.Download, label: `Downloads/${filename}` },
    { dir: BaseDirectory.Document, label: `Documents/${filename}` },
    { dir: BaseDirectory.AppLocalData, label: `App Data/${filename}` },
  ];

  for (const target of targets) {
    try {
      await writeTextFile(filename, jsonContent, { baseDir: target.dir });
      return { locationLabel: target.label };
    } catch {
      // Try next directory target
    }
  }

  // Fallback for browser / Vite preview environment
  if (typeof document !== "undefined" && typeof URL !== "undefined") {
    const blob = new Blob([jsonContent], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { locationLabel: filename };
  }

  throw new Error(
    "Could not write file to storage. Use 'Copy JSON' to back up via clipboard."
  );
}

export async function copyJsonToClipboard(jsonContent: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(jsonContent);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = jsonContent;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error("Clipboard copy is unavailable on this device.");
  }
}
