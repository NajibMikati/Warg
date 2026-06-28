import type { Config } from "tailwindcss";
import { createPreset } from "fumadocs-ui/tailwind-plugin";

/**
 * Tokens are exposed as RGB channel triplets in globals.css so Tailwind's
 * `<alpha-value>` opacity modifiers work (e.g. `bg-primary/10`). Status colors
 * stay vivid and identical across light/dark; only surfaces/text flip.
 *
 * The Fumadocs preset themes the /docs surface. Its global `body`/`*` base
 * rules are overridden by the unlayered rules in globals.css, and its colors
 * use the fd-* token namespace (addGlobalColors: false) so they never collide
 * with the warg design system used by marketing/console. The fd-* tokens are
 * remapped to warg's palette in globals.css.
 */
const config: Config = {
  darkMode: "class",
  presets: [createPreset({ addGlobalColors: false, modifyContainer: false })],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./content/**/*.{md,mdx}",
    "./mdx-components.tsx",
    "./node_modules/fumadocs-ui/dist/**/*.js",
  ],
  theme: {
    extend: {
      colors: {
        // Surfaces — see DESIGN.md §2 for the spec-token → class mapping.
        background: "rgb(var(--background) / <alpha-value>)", // bg-base
        base: "rgb(var(--background) / <alpha-value>)", // alias of bg-base
        surface: "rgb(var(--surface) / <alpha-value>)", // bg-subtle (chrome)
        subtle: "rgb(var(--surface) / <alpha-value>)", // alias of bg-subtle
        card: "rgb(var(--card) / <alpha-value>)", // bg-surface (raised white)
        inset: "rgb(var(--inset) / <alpha-value>)", // bg-inset
        "shell-ground": "rgb(var(--shell-ground) / <alpha-value>)", // app ground behind the floating content panel
        border: "rgb(var(--border) / <alpha-value>)",
        "border-strong": "rgb(var(--border-strong) / <alpha-value>)",
        foreground: "rgb(var(--foreground) / <alpha-value>)",
        secondary: "rgb(var(--secondary-foreground) / <alpha-value>)",
        muted: "rgb(var(--muted-foreground) / <alpha-value>)",
        faint: "rgb(var(--faint-foreground) / <alpha-value>)",
        accent: {
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          hover: "rgb(var(--accent-hover) / <alpha-value>)",
          press: "rgb(var(--accent-press) / <alpha-value>)",
        },
        primary: {
          DEFAULT: "rgb(var(--primary) / <alpha-value>)",
          hover: "rgb(var(--primary-hover) / <alpha-value>)",
          foreground: "rgb(var(--primary-foreground) / <alpha-value>)",
        },
        verified: "rgb(var(--verified) / <alpha-value>)",
        tampered: "rgb(var(--tampered) / <alpha-value>)",
        blocked: "rgb(var(--blocked) / <alpha-value>)",
        pending: "rgb(var(--pending) / <alpha-value>)",
        failed: "rgb(var(--failed) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        // Canonical radius scale — LAYOUT.md §1.1 (the ONE vocabulary; child ≤ parent).
        frame: "var(--radius-frame)", // 12px — the floating content panel vs chrome
        surface: "var(--radius-surface)", // 10px — genuine containers (panel/menu/modal/chip)
        control: "var(--radius-control)", // 6px — buttons/inputs/segmented/pills-on-controls/row wash
        // full is a Tailwind default (9999px) — circles only.

        // DEPRECATED legacy scale — retained so existing screens/marketing/docs don't
        // shift; migrate per-screen to frame/surface/control during step 4, then remove.
        sm: "4px",
        md: "6px",
        lg: "8px",
        xl: "10px",
      },
      transitionTimingFunction: {
        // Strong custom curves — the built-in CSS easings are too weak.
        "out-expo": "cubic-bezier(0.23, 1, 0.32, 1)",
        "in-out-strong": "cubic-bezier(0.77, 0, 0.175, 1)",
        drawer: "cubic-bezier(0.32, 0.72, 0, 1)",
      },
      keyframes: {
        "overlay-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "overlay-out": { from: { opacity: "1" }, to: { opacity: "0" } },
        "panel-in": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        "panel-out": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(100%)" },
        },
        "pop-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        // Centered modal enter — the translate MUST stay in the keyframe, otherwise
        // it clobbers the -50%/-50% centering and the card animates in from a
        // corner. Scales gently from the true center.
        "dialog-in": {
          from: { opacity: "0", transform: "translate(-50%, -50%) scale(0.96)" },
          to: { opacity: "1", transform: "translate(-50%, -50%) scale(1)" },
        },
        "dialog-out": {
          from: { opacity: "1", transform: "translate(-50%, -50%) scale(1)" },
          to: { opacity: "0", transform: "translate(-50%, -50%) scale(0.97)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "overlay-in": "overlay-in 200ms cubic-bezier(0.23,1,0.32,1)",
        "overlay-out": "overlay-out 160ms cubic-bezier(0.23,1,0.32,1)",
        // Enter uses the iOS drawer curve; exit is faster.
        "panel-in": "panel-in 280ms cubic-bezier(0.32,0.72,0,1)",
        "panel-out": "panel-out 200ms cubic-bezier(0.32,0.72,0,1)",
        "pop-in": "pop-in 150ms cubic-bezier(0.23,1,0.32,1)",
        "dialog-in": "dialog-in 200ms cubic-bezier(0.23,1,0.32,1)",
        "dialog-out": "dialog-out 140ms cubic-bezier(0.23,1,0.32,1)",
        "fade-up": "fade-up 300ms cubic-bezier(0.23,1,0.32,1) both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
