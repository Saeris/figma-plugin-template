import { defineConfig } from "vite-plus";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { lint, fmt, mergeLint } from "@saeris/configs";
import manifest from "./package.json" with { type: "json" };

/**
 * `@saeris/configs` enables both `promise-function-async` (force `async` on any
 * promise-returning function) and `require-await` (forbid `async` with no inner
 * `await`). For thin pass-through wrappers like the IPC transport's `request` —
 * which legitimately just return a promise — these two rules are mutually
 * unsatisfiable (and `no-return-await` strips any `await` added to appease them).
 * Relax `require-await` here; the wrappers are correct. TODO: reconcile upstream.
 */
const lintConfig = mergeLint(lint, { rules: { "require-await": "off" } });

/**
 * One config, two build passes, selected by `--mode`. A Figma plugin ships two
 * artifacts with incompatible build settings:
 *
 *   - `--mode main` → `dist/code.js`: the sandbox bundle. Single IIFE file, no
 *     DOM, ES2020-compatible. Built in library mode so there's no HTML wrapper.
 *   - `--mode ui`   → `dist/index.html`: the UI. `viteSingleFile` inlines all
 *     JS/CSS into one HTML (Figma loads exactly one file), so it globally mutates
 *     the build — which is why it can't share a pass with the sandbox bundle.
 *
 * The two passes are orchestrated by the `build` task below (`vp run build`), NOT
 * by a `package.json` script — in Vite+, bare `vp build` always runs the built-in
 * Vite build, so build orchestration must live in `run.tasks`.
 */
export default defineConfig(({ mode }) => {
  const base = {
    lint: lintConfig,
    fmt,
    // Tests cover the environment-agnostic IPC core; node env, no DOM/figma.
    test: {
      name: manifest.name,
      include: ["src/**/*.{test,spec}.{ts,tsx}"],
      exclude: ["**/node_modules/**", "**/dist/**"],
      environment: "node",
      passWithNoTests: true
    },
    // Orchestration: `vp run build` / `vp run dev`. See file header.
    run: {
      tasks: {
        // Defined so `build` can `dependsOn` it (dependsOn references tasks, not
        // bare commands). Lints before producing release artifacts.
        lint: {
          command: "vp lint",
          cache: { input: ["src/**", "vite.config.ts"] }
        },
        "build:main": {
          command: "vp build --mode main",
          cache: {
            input: ["src/main/**", "src/ipc/**", "vite.config.ts"],
            output: ["dist/code.js"]
          }
        },
        "build:ui": {
          command: "vp build --mode ui",
          cache: {
            input: ["src/ui/**", "src/ipc/**", "vite.config.ts"],
            output: ["dist/index.html"]
          }
        },
        manifest: {
          command: "node ./scripts/manifest.mjs",
          cache: {
            input: ["figma.manifest.ts", "scripts/manifest.mjs"],
            output: ["dist/manifest.json"]
          }
        },
        // The orchestrated production build: both passes + manifest, in order.
        build: {
          command: ["vp run build:main", "vp run build:ui", "vp run manifest"],
          dependsOn: ["lint"]
        },
        // Dev loop: rebuild the sandbox on change + serve the UI with HMR.
        // No true HMR for the sandbox (Figma re-runs the plugin on rebuild via its
        // hot-reload toggle); the UI gets real Vite HMR in a browser tab.
        // Neither command exits, and a `command` array runs in sequence, so `--parallel` is what starts them together.
        "dev:main": { command: "vp build --mode main --watch", cache: false },
        "dev:ui": {
          command: "vp dev --mode ui",
          dependsOn: ["dev:main"],
          cache: false
        },
        dev: { command: "vp run --parallel dev:ui", cache: false }
      }
    }
  };

  if (mode === "main") {
    return {
      ...base,
      build: {
        outDir: "dist",
        emptyOutDir: false,
        target: "es2020",
        // Library mode → a single plain JS file with no HTML wrapper.
        lib: {
          entry: "src/main/code.ts",
          formats: ["iife"],
          name: "figmaPluginMain",
          fileName: (): string => "code.js"
        }
      }
    };
  }

  if (mode === "ui") {
    return {
      ...base,
      root: "src/ui",
      plugins: [react(), viteSingleFile()],
      build: {
        outDir: "../../dist",
        emptyOutDir: false,
        target: "esnext",
        cssCodeSplit: false,
        // Inline everything: Figma's `ui` is a single HTML file.
        assetsInlineLimit: 100_000_000,
        chunkSizeWarningLimit: 100_000_000
      }
    };
  }

  // Any other mode (notably `vp test`, which runs with mode "test"): no UI `root`
  // or build branch — just the shared base so Vitest discovers `src/__tests__`.
  return base;
});
