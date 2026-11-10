# Build and install agent changes on your phone

This is the runbook for the situation where an AI agent (or you) changed
MarkText-Android, Android Studio's **Run** button installed the app, but the
change was **not** on the phone. It happened on 2026-11-09 with the caret-handle
fix: the APK on the phone still carried the web bundle from **Sep 20**, because
Gradle packages the Android project's assets and never runs Vite or Capacitor's
`cap sync`.

Use this file whenever you install a build on a physical device.

> **TL;DR — after any web change**
>
> 1. In a terminal at the repository root: `pnpm android:sync`
> 2. In Android Studio: **Shift + F10** (Run)
>    — or from the terminal: `(cd android && bash gradlew installDebug)`
> 3. Make sure the installed APK's `assets/index-*.js` matches `dist/`.
>
> The rest of this file explains why step 1 is mandatory, how to automate it,
> and how to verify step 3.

## Before you start

- `pnpm install` has run in the repository at least once.
- The phone is in developer mode with **USB debugging** enabled and has accepted
  the computer's RSA prompt (`adb devices` shows `device`).
- Android Studio has the project open. `pnpm android:open` opens the `android/`
  folder, which is the usual setup; opening the repository root also works.

---

## The one rule

| What changed | What to do before **Run** |
| --- | --- |
| Anything under `src/`, `third_party/muya/`, `capacitor.config.ts`, or a Capacitor plugin | `pnpm android:sync` |
| Only native Android files (`android/app/src/main/java/`, `AndroidManifest.xml`, `res/`, `*.gradle`) | Nothing — **Run** is enough (the guard stops you if web assets are stale) |
| Both, or you are not sure | `pnpm android:sync` |

`pnpm android:sync` does two things:

1. `pnpm build` — type-checks and bundles the web app into `dist/`.
2. `cap sync android` — copies `dist/` into
   `android/app/src/main/assets/public/` and updates the Capacitor project.

Android Studio's **Run** only runs Gradle. Gradle packages whatever is already
in `android/app/src/main/assets/public/`. A fresh `dist/` alone is not enough.

Since this change, the Android build also **fails fast** when the two are out
of sync (see `verifyWebAssetsSynced` in `android/app/build.gradle`):

```
The Android WebView assets are stale. Run `pnpm android:sync` before building the APK.
```

If you see that message, do exactly that and click **Run** again.

---

## Recommended: make Android Studio sync automatically

This makes **Run** do the right thing every time, so you do not have to
remember the terminal step.

### 1. Check which folder Android Studio opened

Look at the Project view:

- Top-level folders are `app`, `gradle`, `capacitor-android`, … → the project
  directory is `marktext-android/android`. Use `$ProjectFileDir$/..` below.
- Top-level folders are `android`, `src`, `third_party`, … → the project
  directory is the repository root. Use `$ProjectFileDir$` below.

`pnpm android:open` opens the `android/` folder, so the first case is the usual
one.

### 2. Add a “Before launch” step

1. **Run → Edit Configurations…** (or the configuration dropdown next to the
   green Run button → **Edit Configurations…**).
2. Select the **app** configuration under **Android App**.
3. At the bottom, in **Before launch**, click **+** → **Run External Tool**.
4. In the dialog, click **+** to define a new tool:
   - **Name:** `Sync web assets`
   - **Program:** the absolute path printed by `command -v pnpm` in your
     terminal. On this machine it is `/home/wachin/.local/npm/bin/pnpm`; do not
     copy that path if your user name or install location differs.
   - **Arguments:** `android:sync`
   - **Working directory:** `$ProjectFileDir$/..` (or `$ProjectFileDir$` if you
     opened the repository root)
   - Enable the option that shows the tool output in the **Run** window /
     console, so a failure is visible.
5. Click **OK**.
6. Back in **Before launch**, select `Sync web assets` and move it to the
   **top** with the up-arrow, above `Gradle-aware Make` / `Build`.
7. **Apply → OK**.

Now press **Shift + F10** (Run). The order is:

```
Sync web assets  →  Gradle build  →  install on the phone  →  launch
```

The first run is slower because `pnpm build` runs. Later runs only rebuild what
changed.

> **Why an absolute path?** Android Studio is launched from the desktop and
> often gets a shorter `PATH` than your terminal. `pnpm` lives in
> `~/.local/npm/bin` on this machine, which is added by `.bashrc` and is not
> guaranteed to be visible to the IDE. The absolute path avoids
> `pnpm: command not found`.
>
> If `command -v pnpm` prints nothing, install pnpm first (`corepack enable`, or
> `npm install -g pnpm`) — the repository requires it. If you prefer a shell,
> `/bin/bash` with arguments `-lc "pnpm android:sync"` also works when the IDE's
> login shell can see pnpm; the absolute path is the reliable choice.

---

## Terminal only (no Android Studio clicks)

From the repository root:

```sh
cd ~/AndroidStudioProjects/marktext-android

pnpm android:sync
(cd android && bash gradlew installDebug)
```

`installDebug` builds and installs the debug app on the connected device. If
the phone is not connected/authorized:

```sh
adb devices        # must show "device", not "unauthorized"
```

Launch the app afterwards (Android Studio does this for you):

```sh
adb shell monkey -p io.github.renakoni.marktextandroid.debug \
  -c android.intent.category.LAUNCHER 1
```

Notes:

- `android/gradlew` is stored without the executable bit in this repository.
  Use `bash gradlew …` (as above), or run `chmod +x android/gradlew` once.
- The debug app has package id `io.github.renakoni.marktextandroid.debug` and
  the launcher label **MarkText Debug**. The release app is
  `io.github.renakoni.marktextandroid` (label **MarkText**) and is a separate
  install with separate data.
- If more than one device is attached, set `ANDROID_SERIAL=<serial>` before the
  Gradle command (see `adb devices -l`).

### Shortest path when only the web changed

```sh
pnpm android:sync && (cd android && bash gradlew installDebug)
```

### Shortest path when only native Android changed

```sh
(cd android && bash gradlew installDebug)
```

### Do not use these as a substitute for syncing

- **Apply Changes** — it updates code in a running process, not packaged web
  assets.
- **Build → Rebuild Project / Clean Project** — still Gradle only.
- **`pnpm dev`** — a Vite browser preview; it does not touch the phone.
- Installing an old `android/app/build/outputs/apk/debug/app-debug.apk` without
  rebuilding — Gradle may consider it up to date.

---

## Verify the phone really has the new web bundle

The build succeeding is not proof that the APK contains the new bundle. Check
the hashed bundle name that Vite emitted.

### 1. The two trees must match

```sh
grep -o 'assets/index-[^"]*\.js' dist/index.html
grep -o 'assets/index-[^"]*\.js' android/app/src/main/assets/public/index.html
```

Both lines must print the **same** file name. Or simply:

```sh
cmp dist/index.html android/app/src/main/assets/public/index.html \
  && echo "web assets in sync"
```

### 2. The installed APK must contain that bundle

```sh
APK=$(adb shell pm path io.github.renakoni.marktextandroid.debug \
  | head -1 | sed 's/package://' | tr -d '\r')

adb pull "$APK" /tmp/marktext-installed.apk >/dev/null

unzip -p /tmp/marktext-installed.apk assets/public/index.html \
  | grep -o 'assets/index-[^"]*\.js'
```

This must print the same `index-*.js` name as step 1. If it prints an older
name, the build was stale — run `pnpm android:sync` and install again.

For the 2026-11-09 caret-handle fix, this check is what exposed the problem: the
phone held the Sep 20 bundle while `dist/` held the new one. The hash itself
changes with every build; what matters is that all three lines agree.

---

## Special cases

### You changed `third_party/muya`

The app imports `@muyajs/core` from **`node_modules/@muyajs/core`**, not
directly from `third_party/muya`. `pnpm android:sync` does **not** copy the
vendored tree into `node_modules`, so the APK can still contain the old Muya
even after a successful sync.

After editing `third_party/muya`:

```sh
cp -a third_party/muya/src/. node_modules/@muyajs/core/src/

pnpm exec vitest run src/features/editor/muyaVendorSyncContract.test.ts
```

The contract test fails if the two trees differ. Then run
`pnpm android:sync` as usual. (If `node_modules/@muyajs/core` does not exist,
run `pnpm install` first.)

### You changed Capacitor config or added a plugin

Run:

```sh
pnpm install
pnpm android:sync
```

`cap sync` updates the Android plugin registration; Gradle alone does not.

### `INSTALL_FAILED_UPDATE_INCOMPATIBLE`

The installed app was signed with a different debug keystore than the one
Gradle is using now. Android refuses to replace it.

- Preferred: install from Android Studio, which uses the same
  `~/.android/debug.keystore` as your earlier installs.
- Or uninstall the debug app first
  (`adb uninstall io.github.renakoni.marktextandroid.debug`) — this deletes its
  local drafts, recents, and settings.
- Do not mix a release APK and a debug APK and expect one to update the other;
  they have different package ids.

### The app opens but still looks old

1. Confirm the launcher you opened: **MarkText Debug** vs **MarkText**.
2. Complete the verification above (the `index-*.js` check).
3. Force-stop and relaunch:

   ```sh
   adb shell am force-stop io.github.renakoni.marktextandroid.debug
   adb shell monkey -p io.github.renakoni.marktextandroid.debug \
     -c android.intent.category.LAUNCHER 1
   ```

4. If the APK bundle matches and the app still looks old, the change may not
   affect what you are looking at (wrong document, cached reading position) —
   or the code path was not rebuilt. Re-run `pnpm android:sync`.

---

## Pre-install checklist

Run these from the repository root before declaring a change installed:

- [ ] `pnpm typecheck`
- [ ] `pnpm test` (includes the Muya vendor-sync contract test)
- [ ] If `third_party/muya` changed: copied into
      `node_modules/@muyajs/core/src/` and the contract test passed
- [ ] `pnpm android:sync`
- [ ] `cmp dist/index.html android/app/src/main/assets/public/index.html` is silent
- [ ] **Run** in Android Studio (or `bash gradlew installDebug`)
- [ ] The installed-APK check above prints the same `index-*.js`
- [ ] On the phone: force-stop/relaunch, then perform the scenario that was fixed

---

## What to tell an AI agent working on this repo

Paste this into the request, or keep it as the definition of done:

> Make the change in this repository. Before saying it is fixed:
> run `pnpm typecheck` and `pnpm test`; if `third_party/muya` changed, copy it
> into `node_modules/@muyajs/core/src/` and run the vendor-sync contract test;
> run `pnpm android:sync`; verify that `dist/index.html` and
> `android/app/src/main/assets/public/index.html` reference the same
> `assets/index-*.js`; and tell me whether I must click Run in Android Studio or
> run an `installDebug` command. Do not claim the phone has the change until the
> installed APK is verified.

The agent can verify the APK with the commands in
[Verify the phone really has the new web bundle](#verify-the-phone-really-has-the-new-web-bundle)
when the phone is connected.

---

## Why this exists

Capacitor splits the app into two build systems:

- Vite builds `src/` into `dist/`.
- Gradle packages `android/app/src/main/assets/public/`.
- `cap sync` is the bridge between them.

Android Studio's Run button only drives Gradle. Without `cap sync`, a changed
`dist/` is ignored and the APK silently keeps the previous web bundle. That is
why a correct fix can appear broken on the phone, and why the Gradle guard was
added: an out-of-sync build now stops with an actionable message instead of
installing an old editor.
