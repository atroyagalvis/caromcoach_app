# CaromCoach App Template

First template built with **Tauri v2 + React (Vite/TypeScript) + local SQLite (`tauri-plugin-sql`)**, running locally on Android and PC with no external web server required.

## Prerequisites (Windows)

1. **Node.js (LTS)** & **Rust (`rustup`)** & **Visual Studio C++ Build Tools**:
   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Rustlang.Rustup
   winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
   ```
   After installing, close and reopen PowerShell so `node`, `npm`, `cargo`, and `rustup` are on your `PATH`.

2. **Android Studio (SDK + NDK + Bundled JDK)** for Android builds:
   - Install Android Studio (`winget install Google.AndroidStudio` or from https://developer.android.com/studio).
   - Open Android Studio → **More Actions → SDK Manager**:
     - **SDK Platforms**: install the latest Android SDK Platform.
     - **SDK Tools**: check **Android SDK Build-Tools**, **Android SDK Command-line Tools (latest)**, **Android SDK Platform-Tools**, and **NDK (Side by side)**.
   - Set environment variables in PowerShell (adjust the NDK version folder to match what you installed):
     ```powershell
     [Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Android\Android Studio\jbr", "User")
     [Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
     $ndkDir = (Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\ndk" | Sort-Object Name -Descending | Select-Object -First 1).FullName
     [Environment]::SetEnvironmentVariable("NDK_HOME", $ndkDir, "User")
     ```
   - Reopen PowerShell and add Android Rust targets:
     ```powershell
     rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
     ```

## Setup & Test on Your Android Phone

1. Install dependencies and initialize Android:
   ```powershell
   npm install
   npm run tauri android init
   ```

2. **Option A — Production release APK (signed & ready to install):**
   ```powershell
   # Fast single-ABI build for modern 64-bit Android phones
   npm run tauri android build -- --apk --target aarch64

   # Or universal APK (all Android architectures)
   npm run tauri android build -- --apk
   ```
   Transfer the generated `CaromCoach-v*.apk` from:
   `src-tauri\gen\android\app\build\outputs\apk\universal\release\`
   to your phone (USB, Google Drive, or `adb install`) and tap to install.

   *(For quick debug builds without release optimization, run `npm run tauri android build -- --apk --debug --target aarch64`, which outputs to `...\apk\universal\debug\`.)*

3. **Option B — Live dev on your phone over USB (with hot reload):**
   - On your Android phone: **Settings → About phone → tap Build number 7 times** to unlock Developer Options, then enable **USB debugging**.
   - Plug your phone into your PC via USB and accept the **Allow USB debugging** prompt on your phone.
   - Run:
     ```powershell
     npx tauri android dev
     ```

## Test & Package on PC (Windows)

```powershell
# Run locally on Windows
npm run tauri dev

# Build an installable Windows package (.msi / .exe)
npm run tauri build
```
