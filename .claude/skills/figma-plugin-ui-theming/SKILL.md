---
name: figma-plugin-ui-theming
description: How to style the plugin UI (src/ui) so it matches Figma's editor and follows the user's light/dark/FigJam theme, using the official --figma-color-* CSS variables. Use when building or styling UI components, fixing UI that looks wrong in dark mode, or deciding on a component library.
---

# Figma Plugin UI Theming

The plugin UI is a real iframe (`src/ui`), so you style it with normal CSS — but to
look native and respect the user's theme, use **Figma's official CSS variables**
instead of hard-coded colors. Docs:
https://developers.figma.com/docs/plugins/css-variables/

## Enable theme variables

The sandbox must opt in when opening the UI (already done in `src/main/code.ts`):

```ts
figma.showUI(__html__, { themeColors: true });
```

With `themeColors: true`, Figma injects a `<style>` block of `--figma-color-*`
variables into the iframe and adds a class to `<html>`:

- `figma-light` or `figma-dark` (Figma Design), and FigJam-specific variants.
- The variables **update live** when the user switches theme — no JS needed.

## Use the variables (never hard-code colors)

```css
.panel {
  background: var(--figma-color-bg);
  color: var(--figma-color-text);
  border: 1px solid var(--figma-color-border);
}
.primary-button {
  background: var(--figma-color-bg-brand);
  color: var(--figma-color-text-onbrand);
}
.primary-button:hover {
  background: var(--figma-color-bg-brand-hover);
}
```

### The variables you'll reach for most

| Purpose                    | Variable                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------- |
| Default surface / text     | `--figma-color-bg`, `--figma-color-text`                                               |
| Secondary/tertiary text    | `--figma-color-text-secondary`, `--figma-color-text-tertiary`                          |
| Borders                    | `--figma-color-border`, `--figma-color-border-strong`, `--figma-color-border-selected` |
| Primary action             | `--figma-color-bg-brand`, `--figma-color-bg-brand-hover`, `--figma-color-text-onbrand` |
| Danger / success / warning | `--figma-color-bg-danger`, `--figma-color-bg-success`, `--figma-color-bg-warning`      |
| Icons                      | `--figma-color-icon`, `--figma-color-icon-secondary`                                   |

There are 150+ tokens organized by **type** (bg/text/icon/border) × **role**
(brand/danger/warning/success/component) × **prominence/state** (secondary, hover,
pressed, disabled, selected). Compose the name from those parts.

## Components in this template

This template **vendors a tiny set of components** in `src/ui/components/` (`Button`, `Input`) styled with the variables above, so it carries no UI dependency. Extend this local set for simple UIs.

## Component libraries

Checked in November 2026. This space is moving, so confirm the status of anything below before relying on it.

- **PropsKit** is Figma's own `fig-*` kit, and [it can only be used with generative plugins](https://help.figma.com/hc/en-us/articles/41306719221143-PropsKit-component-playground). In July 2026 [Figma staff said](https://forum.figma.com/ask-the-community-7/will-classic-plugins-be-able-to-use-propkit-and-the-new-generative-plugin-apis-55286) it's planned for classic plugins "in the coming months". Check the [plugin updates](https://developers.figma.com/docs/plugins/updates/) page before choosing anything else.
- **[`figma-kit`](https://github.com/tigranpetrossian/figma-kit)** is the closest fit for this template: React components on Base UI, MIT licensed, typed, and styled with the same `--figma-color-*` variables. It's still in beta, warns of breaking changes before its final release, and has no written docs yet.
- **[FigUI3](https://github.com/rogie/figui3)** (`@rogieking/figui3`) is a framework-agnostic web component library from PropsKit's author, with the same `fig-*` element names. It has stable releases, but it needs more setup in React, and part of it isn't MIT licensed.
- **`@create-figma-plugin/ui`** is Preact, so it needs a `react`→`preact/compat` alias in `vite.config.ts`.

### Using `figma-kit`

Install the `beta` tag, because `latest` is still an empty `0.0.0`, along with its `@base-ui/react` peer. Pin an exact version while it's in beta. Import `figma-kit/styles.css` once in `src/ui/main.tsx`, then import components by name. `Button` and `Input` replace the vendored pair directly, apart from `variant="brand"` becoming `variant="primary"`.

Importing just those two took this template's `dist/index.html` from 233 KB to 635 KB (72 KB to 189 KB gzipped), and the UI is inlined into one file. Controls look unstyled in a plain browser tab, because Figma is what injects the variables. `figma-kit/figma-development-theme.css` provides them outside Figma.

### Using FigUI3

**Check the license first.** The core (`fig.js`, `fig-layer.js` and their CSS) is MIT, but `fig-editor` and `fig-lab` are PolyForm Shield, a non-compete license that isn't open source. `fig-select` and the full fill picker live in `fig-editor`, so importing them brings that license into the plugin. Import only the core unless the user has read those terms and accepted them.

**Check the size.** The UI is inlined into one file, and adopting the core took this template's `dist/index.html` from 233 KB to 830 KB (72 KB to 208 KB gzipped).

Register the elements before the first render. The dynamic import stops the bundler from dropping them as unused:

```tsx
import "@rogieking/figui3/fig.css";

const bootstrap = async (): Promise<void> => {
  await import("@rogieking/figui3/fig.js");
  createRoot(container).render(<App />);
};

void bootstrap();
```

The package ships no type declarations, so add `declare module "@rogieking/figui3/fig.js";` and JSX types for the tags you use ([upstream example](https://github.com/rogie/figui3/blob/main/skills/figui3/react.md)). React's `onChange` fires on these elements, but it types `currentTarget` as a plain `HTMLElement`, so reading `.value` needs a cast.

## Tips

- Match Figma's metrics: 11px base font, 24–32px control heights, 6px radii, tight
  spacing — that's what makes a plugin feel native, as much as the colors do.
- Test both themes: toggle Figma's appearance (or temporarily add `class="figma-dark"`
  to `<html>` when developing the UI standalone in a browser).
- Don't ship your own light/dark logic — let the injected variables do it.

## Related skills

- `figma-plugin-architecture` — the UI thread and how it talks to the sandbox.
- `figma-plugin-publishing` — Community listing art vs. in-plugin UI.
