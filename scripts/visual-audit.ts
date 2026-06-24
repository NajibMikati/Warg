/*
 * Visual audit — pure capture utility (no app code touched).
 *
 * Captures the full rendered product for visual review:
 *   • marketing — every built page with content (full-page, all breakpoints)
 *   • docs      — the /docs LANDING page only (light + dark)
 *   • console   — every content page + every drawer/overlay/modal state it can
 *                 open generically (no per-state URL needed)
 *
 * No auth (no login yet) — pages are visited directly. Output goes to
 * /visual-audit/<area>/<route-or-state>/<width>-<theme>.png, plus an index.html
 * gallery, a console summary, and fetched design references.
 *
 * Run (from repo root):
 *   # against local dev (start both servers first):
 *   #   pnpm --filter web dev            # http://localhost:3210  (marketing + console)
 *   #   (cd apps/docs && next dev -p 3066)  # http://localhost:3066  (/docs)
 *   pnpm audit:visual
 *
 *   # against prod / a preview (one host serves all three, /docs is rewritten):
 *   BASE_URL=https://trywarg.vercel.app DOCS_URL=https://trywarg.vercel.app pnpm audit:visual
 */

import { chromium } from "playwright";
import type { BrowserContext, Page } from "playwright";
import fs from "node:fs";
import path from "node:path";

// ── Config ──────────────────────────────────────────────────────────────────

const WEB = (process.env.BASE_URL ?? "http://localhost:3210").replace(/\/$/, "");
const DOCS = (process.env.DOCS_URL ?? "http://localhost:3066").replace(/\/$/, "");
const OUT = path.resolve(process.cwd(), "visual-audit");

// Breakpoints + scale are tunable via env. Default to the full set so every
// size is covered; run against prod (compiled) keeps it fast.
const WIDTHS = (process.env.WIDTHS ?? "360,390,414,768,1024,1280,1440").split(",").map(Number);
const DRAWER_WIDTHS = (process.env.DRAWER_WIDTHS ?? "390,768,1280").split(",").map(Number);
const SCALE = Number(process.env.SCALE ?? "1");
const NAV_TIMEOUT = 30_000;

type Theme = "light" | "dark";

/** Marketing — all built pages with content. Unbuilt ones 404 and are skipped. */
const MARKETING_ROUTES = [
  "/",
  "/product/monitor",
  "/product/governance",
  "/product/reversibility",
  "/product/integrity",
  "/integrations",
  "/integrations/stripe",
  "/integrations/github",
  "/pricing",
  "/blog",
];

/** Console — every content page (dynamic detail pages are discovered at runtime). */
const CONSOLE_ROUTES_ALL = [
  "/console",
  "/console/monitor",
  "/console/monitor/runs",
  "/console/monitor/agents",
  "/console/monitor/events",
  "/console/monitor/costs",
  "/console/monitor/approvals",
  "/console/monitor/reversibility",
  "/console/governance",
  "/console/governance/rules",
  "/console/governance/tiers",
  "/console/governance/activity",
  "/console/reversibility",
  "/console/integrity",
  "/console/settings",
  "/console/settings/keys",
  "/console/settings/connectors",
  "/console/settings/connect",
  "/console/settings/members",
  "/console/settings/billing",
  "/console/settings/security",
  "/console/settings/appearance",
];

// Optional patch-run override: capture only these console routes (base + drawers).
const CONSOLE_ROUTES = process.env.CONSOLE_ROUTES_OVERRIDE
  ? process.env.CONSOLE_ROUTES_OVERRIDE.split(",").map((s) => s.trim()).filter(Boolean)
  : CONSOLE_ROUTES_ALL;

// ── Manifest ────────────────────────────────────────────────────────────────

interface Shot {
  area: "marketing" | "docs" | "console";
  group: string; // route
  state: string; // "page" or a drawer label
  width: number;
  theme: Theme;
  file: string; // path relative to OUT
}
const shots: Shot[] = [];
const skipped: { area: string; route: string; reason: string }[] = [];
const drawerCounts: Record<string, Set<string>> = {};

// ── Helpers ─────────────────────────────────────────────────────────────────

function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
}
function slug(s: string) {
  return (
    s
      .replace(/^\//, "")
      .replace(/\/$/, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "home"
  );
}

async function newCtx(width: number, theme: Theme): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    deviceScaleFactor: SCALE,
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  // tsx/esbuild wraps named fns with a __name() helper; define a no-op shim in
  // the page so functions we pass to evaluate() don't ReferenceError on it.
  // Passed as a raw string so esbuild never transforms (and re-breaks) it.
  await ctx.addInitScript(
    "globalThis.__name = globalThis.__name || function (f) { return f; };",
  );
  // Seed next-themes (attribute="class", storageKey "theme") BEFORE app scripts
  // run, so the html class is correct on first paint. Fumadocs uses the same key.
  await ctx.addInitScript((t) => {
    try {
      localStorage.setItem("theme", t as string);
    } catch {
      /* ignore */
    }
  }, theme);
  ctx.setDefaultNavigationTimeout(NAV_TIMEOUT);
  return ctx;
}

/** Land on a page, kill motion, ensure fonts + scroll-reveal have settled. */
async function settle(page: Page) {
  // Freeze all animation/transition so shots are composed end-states.
  await page.addStyleTag({
    content:
      "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important;caret-color:transparent!important}",
  });
  try {
    await page.evaluate(() => (document as any).fonts?.ready);
  } catch {
    /* ignore */
  }
  // Step through the whole page so every IntersectionObserver reveal fires
  // (a single jump misses thresholded observers), then return to the top.
  await page
    .evaluate(async () => {
      await new Promise<void>((resolve) => {
        let y = 0;
        const step = Math.max(280, Math.floor(window.innerHeight * 0.8));
        const tick = () => {
          window.scrollTo(0, y);
          y += step;
          if (y < document.body.scrollHeight + window.innerHeight) {
            setTimeout(tick, 40);
          } else {
            window.scrollTo(0, 0);
            setTimeout(resolve, 120);
          }
        };
        tick();
      });
    })
    .catch(() => {});
  await page.waitForTimeout(150);
}

async function goto(page: Page, url: string): Promise<number> {
  // One retry — the local dev server occasionally stalls compiling a route.
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await page.goto(url, { waitUntil: "domcontentloaded" });
      // Cap the idle wait — Next dev keeps an HMR socket open, so full networkidle
      // can stall near the nav timeout. A short bounded wait is enough to settle.
      await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
      return res?.status() ?? 0;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

// ── Base page capture ─────────────────────────────────────────────────────────

async function captureBase(
  area: Shot["area"],
  base: string,
  routes: string[],
  themes: Theme[],
  widths: number[],
) {
  for (const theme of themes) {
    // One context (theme + scale fixed) and one navigation per route; we resize
    // the viewport across breakpoints and re-shoot without reloading. Full-page
    // layout reflows on resize, so each width still gets a true full-page shot.
    const ctx = await newCtx(widths[0], theme);
    const page = await ctx.newPage();
    for (const route of routes) {
      const url = base + route;
      try {
        const status = await goto(page, url);
        if (status >= 400) {
          recordSkip(area, route, `HTTP ${status}`);
          continue;
        }
        // A bare-bones page (login wall / empty stub) has almost no DOM text.
        const textLen = await page
          .evaluate(() => document.body?.innerText?.trim().length ?? 0)
          .catch(() => 0);
        if (textLen < 40) {
          recordSkip(area, route, `empty (${textLen} chars)`);
          continue;
        }
        const dir = path.join(OUT, area, slug(route));
        ensureDir(dir);
        for (const width of widths) {
          try {
            await page.setViewportSize({ width, height: 900 });
            await settle(page);
            const file = path.join(dir, `${width}-${theme}.png`);
            await page.screenshot({ path: file, fullPage: true });
            shots.push({
              area,
              group: route,
              state: "page",
              width,
              theme,
              file: path.relative(OUT, file),
            });
            log(`✓ ${area} ${route} ${width}-${theme}`);
          } catch (e) {
            recordSkip(area, route, `${width}-${theme} error: ${(e as Error).message.split("\n")[0]}`);
          }
        }
      } catch (e) {
        recordSkip(area, route, `error: ${(e as Error).message.split("\n")[0]}`);
      }
    }
    await ctx.close();
  }
}

// ── Per-section capture (marketing) ───────────────────────────────────────────

/**
 * Shoot each top-level section of a page individually. Element screenshots scroll
 * the section into view first (firing its reveal) and capture its full height even
 * when taller than the viewport, so nothing scroll-revealed is missed.
 */
async function captureSections(
  area: Shot["area"],
  base: string,
  routes: string[],
  themes: Theme[],
  widths: number[],
) {
  for (const theme of themes) {
    const ctx = await newCtx(widths[0], theme);
    const page = await ctx.newPage();
    for (const route of routes) {
      const url = base + route;
      try {
        const status = await goto(page, url);
        if (status >= 400) continue;
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 });
          await settle(page);
          // Outermost sections only (not sections nested inside other sections).
          let handles = await page.$$("main section:not(section section), main > section");
          if (handles.length < 2) handles = await page.$$("section:not(section section)");
          if (handles.length < 2) handles = await page.$$("main > div > *");
          const dir = path.join(OUT, area, slug(route), "sections");
          let i = 0;
          for (const h of handles) {
            try {
              const box = await h.boundingBox();
              if (!box || box.height < 120 || box.width < 80) continue;
              await h.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
              await page.waitForTimeout(150);
              ensureDir(dir);
              const file = path.join(dir, `${String(i).padStart(2, "0")}-${width}-${theme}.png`);
              await h.screenshot({ path: file });
              shots.push({
                area,
                group: route,
                state: `section ${String(i).padStart(2, "0")}`,
                width,
                theme,
                file: path.relative(OUT, file),
              });
              i++;
            } catch {
              /* skip a single section, keep going */
            }
          }
          log(`✓ sections ${area} ${route} ${width}-${theme} (${i})`);
        }
      } catch (e) {
        recordSkip(area, route, `sections error: ${(e as Error).message.split("\n")[0]}`);
      }
    }
    await ctx.close();
  }
}

// ── Drawer / overlay discovery ────────────────────────────────────────────────

const TRIGGER_SELECTOR = [
  "[aria-haspopup]",
  'button[aria-expanded="false"]',
  '[data-state="closed"]',
  "main tbody tr",
  "main table tbody tr",
].join(",");

const TRIGGER_TEXT =
  /^(manage|connect|view|approve|reject|open|edit|filter|new|add|details|roll|reveal|invite|upgrade|configure|create|assign)\b/i;

/** Count visible overlays so we can tell when a click opened something new. */
async function overlayCount(page: Page): Promise<number> {
  return page
    .evaluate(() => {
      const sel =
        '[role="dialog"],[role="menu"],[data-state="open"],[data-radix-popper-content-wrapper],.fixed[role],[aria-modal="true"]';
      return Array.from(document.querySelectorAll(sel)).filter((el) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).length;
    })
    .catch(() => 0);
}

async function closeOverlays(page: Page) {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(120);
  }
  // Click a neutral corner to dismiss popovers that ignore Escape.
  await page.mouse.click(5, 5).catch(() => {});
  await page.waitForTimeout(120);
}

async function captureDrawers(theme: Theme, widths: number[]) {
  for (const width of widths) {
    const ctx = await newCtx(width, theme);
    const page = await ctx.newPage();
    for (const route of CONSOLE_ROUTES) {
      const url = WEB + route;
      try {
        const status = await goto(page, url);
        if (status >= 400) continue;
        await settle(page);

        // The command menu (⌘K) — a global overlay, captured once per page.
        await tryCommandMenu(page, route, width, theme);

        // Collect candidate triggers, dedupe by label, cap to keep it manageable.
        const handles = await page.$$(TRIGGER_SELECTOR);
        const seen = new Set<string>();
        let opened = 0;
        for (const h of handles) {
          if (opened >= 6) break;
          let label = "";
          try {
            if (!(await h.isVisible())) continue;
            label =
              (await h.getAttribute("aria-label")) ||
              (await h.innerText().catch(() => "")) ||
              "";
            label = label.trim().split("\n")[0].slice(0, 40);
            const tag = await h.evaluate((el) => el.tagName.toLowerCase());
            const isRow = tag === "tr";
            if (!isRow && label && !TRIGGER_TEXT.test(label) && !(await h.getAttribute("aria-haspopup")))
              continue;
            const key = (isRow ? "row" : label || "trigger").toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);

            const before = await overlayCount(page);
            await h.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
            await h.click({ timeout: 2500 });
            await page.waitForTimeout(500);
            const after = await overlayCount(page);
            if (after <= before) {
              // Maybe navigated (row → detail page) instead of opening an overlay.
              if (page.url() !== url) {
                await settle(page);
                await saveDrawer(route, key || "navigated", width, theme, page, true);
                opened++;
                await page.goBack({ waitUntil: "networkidle" }).catch(() => {});
                await settle(page);
              }
              continue;
            }
            await saveDrawer(route, key, width, theme, page, false);
            opened++;
            await closeOverlays(page);
          } catch {
            await closeOverlays(page).catch(() => {});
          }
        }
      } catch {
        /* page-level failure — keep going */
      }
    }
    await ctx.close();
  }
}

async function tryCommandMenu(page: Page, route: string, width: number, theme: Theme) {
  try {
    const before = await overlayCount(page);
    await page.keyboard.press("Meta+k");
    await page.waitForTimeout(400);
    let after = await overlayCount(page);
    if (after <= before) {
      await page.keyboard.press("Control+k");
      await page.waitForTimeout(400);
      after = await overlayCount(page);
    }
    if (after > before) {
      await saveDrawer(route, "command-menu", width, theme, page, false);
      await closeOverlays(page);
    }
  } catch {
    /* ignore */
  }
}

async function saveDrawer(
  route: string,
  label: string,
  width: number,
  theme: Theme,
  page: Page,
  fullPage: boolean,
) {
  const dir = path.join(OUT, "console", slug(route), "states");
  ensureDir(dir);
  const file = path.join(dir, `${slug(label)}-${width}-${theme}.png`);
  await page.screenshot({ path: file, fullPage });
  shots.push({
    area: "console",
    group: route,
    state: label,
    width,
    theme,
    file: path.relative(OUT, file),
  });
  (drawerCounts[route] ??= new Set()).add(label);
  log(`  ↳ drawer ${route} :: ${label} ${width}-${theme}`);
}

// ── Dynamic console detail pages (runs/[id], agents/[agentId]) ─────────────────

async function discoverDynamic(): Promise<string[]> {
  const found: string[] = [];
  const ctx = await newCtx(1280, "light");
  const page = await ctx.newPage();
  const probes: [string, RegExp][] = [
    ["/console/monitor/runs", /^\/console\/monitor\/runs\/[^/]+$/],
    ["/console/monitor/agents", /^\/console\/monitor\/agents\/[^/]+$/],
  ];
  for (const [listRoute, pattern] of probes) {
    try {
      const status = await goto(page, WEB + listRoute);
      if (status >= 400) continue;
      const href = await page.evaluate((pat) => {
        const re = new RegExp(pat);
        const a = Array.from(document.querySelectorAll("a[href]")).find((el) =>
          re.test(new URL((el as HTMLAnchorElement).href).pathname),
        );
        return a ? new URL((a as HTMLAnchorElement).href).pathname : null;
      }, pattern.source);
      if (href) found.push(href);
    } catch {
      /* ignore */
    }
  }
  await ctx.close();
  return found;
}

// ── References ────────────────────────────────────────────────────────────────

async function fetchReferences() {
  const dir = path.join(OUT, "references");
  ensureDir(dir);
  const refs: [string, string][] = [
    ["https://mintlify.com/design.md", "mintlify-design.md"],
    ["https://vercel.com/design.md", "vercel-design.md"],
  ];
  for (const [url, name] of refs) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "warg-visual-audit" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(path.join(dir, name), await r.text());
      log(`✓ reference ${name}`);
    } catch (e) {
      log(`✗ reference ${url}: ${(e as Error).message}`);
    }
  }
}

// ── Index + summary ───────────────────────────────────────────────────────────

/**
 * Reconstruct the shot list from PNGs already on disk, so the gallery reflects
 * every capture even across separate partial runs (e.g. console from local +
 * docs from prod). File layout encodes area / route / state / width / theme.
 */
function scanShots(): Shot[] {
  const out: Shot[] = [];
  const routeBySlug = new Map<string, string>();
  for (const r of [...MARKETING_ROUTES, ...CONSOLE_ROUTES_ALL, "/docs"]) routeBySlug.set(slug(r), r);
  for (const area of ["marketing", "docs", "console"] as const) {
    const adir = path.join(OUT, area);
    if (!fs.existsSync(adir)) continue;
    for (const groupSlug of fs.readdirSync(adir)) {
      const gdir = path.join(adir, groupSlug);
      if (!fs.statSync(gdir).isDirectory()) continue;
      const route = routeBySlug.get(groupSlug) ?? "/" + groupSlug.replace(/-/g, "/");
      for (const entry of fs.readdirSync(gdir)) {
        const ep = path.join(gdir, entry);
        if (fs.statSync(ep).isDirectory() && (entry === "states" || entry === "sections")) {
          for (const f of fs.readdirSync(ep)) {
            const m = f.match(/^(.*)-(\d+)-(light|dark)\.png$/);
            if (!m) continue;
            const state = entry === "sections" ? `section ${m[1]}` : m[1];
            out.push({ area, group: route, state, width: +m[2], theme: m[3] as Theme, file: path.relative(OUT, path.join(ep, f)) });
          }
        } else if (entry.endsWith(".png")) {
          const m = entry.match(/^(\d+)-(light|dark)\.png$/);
          if (!m) continue;
          out.push({ area, group: route, state: "page", width: +m[1], theme: m[2] as Theme, file: path.relative(OUT, path.join(gdir, entry)) });
        }
      }
    }
  }
  return out;
}

function buildIndex() {
  const all = scanShots();
  const drawerByRoute: Record<string, Set<string>> = {};
  for (const s of all) {
    if (s.area === "console" && s.state !== "page") (drawerByRoute[s.group] ??= new Set()).add(s.state);
  }
  const byArea: Record<string, Record<string, Shot[]>> = {};
  for (const s of all) {
    ((byArea[s.area] ??= {})[s.group] ??= []).push(s);
  }
  const order = ["marketing", "docs", "console"];
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

  let body = "";
  for (const area of order) {
    const groups = byArea[area];
    if (!groups) continue;
    body += `<section><h2>${esc(area)}</h2>`;
    for (const group of Object.keys(groups).sort()) {
      const list = groups[group];
      const pages = list.filter((s) => s.state === "page");
      const states = list.filter((s) => s.state !== "page");
      body += `<h3>${esc(group)} <span class="count">${list.length}</span></h3><div class="grid">`;
      for (const s of [...pages, ...states].sort(
        (a, b) => a.state.localeCompare(b.state) || a.width - b.width || a.theme.localeCompare(b.theme),
      )) {
        const cap = `${s.state === "page" ? "page" : "▸ " + s.state} · ${s.width} · ${s.theme}`;
        body += `<figure><a href="${esc(s.file)}" target="_blank"><img loading="lazy" src="${esc(s.file)}"></a><figcaption>${esc(cap)}</figcaption></figure>`;
      }
      body += `</div>`;
    }
    body += `</section>`;
  }

  const consoleDrawerSummary = Object.entries(drawerByRoute)
    .map(([r, set]) => `<li><code>${esc(r)}</code> — ${set.size} state(s): ${[...set].map(esc).join(", ")}</li>`)
    .join("");
  const skipList = skipped
    .map((s) => `<li><code>${esc(s.route)}</code> (${esc(s.area)}) — ${esc(s.reason)}</li>`)
    .join("");

  const themes = [...new Set(all.map((s) => s.theme))].join(", ");
  const widths = [...new Set(all.map((s) => s.width))].sort((a, b) => a - b).join(", ");
  const consoleRoutes = [...new Set(all.filter((s) => s.area === "console").map((s) => s.group))].length;

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>warg — visual audit</title>
<style>
:root{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16181d;background:#fcfcfd}
*{box-sizing:border-box}body{margin:0;padding:32px;max-width:1500px;margin:0 auto}
h1{font-size:24px;letter-spacing:-.02em}h2{margin-top:48px;text-transform:capitalize;border-bottom:1px solid #e8e9ec;padding-bottom:8px}
h3{margin-top:28px;font-size:15px;color:#16181d}.count{color:#8a8f98;font-weight:400;font-size:12px;margin-left:6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;margin-top:12px}
figure{margin:0;border:1px solid #e8e9ec;border-radius:10px;overflow:hidden;background:#fff}
figure img{width:100%;display:block;background:#f0f1f3}
figcaption{font-size:11px;color:#5b5f66;padding:8px 10px;font-variant-numeric:tabular-nums}
.summary{margin-top:16px;background:#fff;border:1px solid #e8e9ec;border-radius:10px;padding:16px 20px}
.summary li{margin:4px 0;font-size:13px}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:#f0f1f3;padding:1px 5px;border-radius:4px}
.meta{color:#5b5f66;font-size:13px}
</style></head><body>
<h1>warg — visual audit</h1>
<p class="meta">${all.length} screenshots · widths ${widths} · themes ${themes} · captured ${new Date().toISOString()}</p>
<div class="summary"><strong>Console summary</strong>
<ul>
<li>Content pages captured (console): ${consoleRoutes}</li>
<li>Breakpoints: ${widths}</li>
<li>Themes: ${themes}</li>
<li>Total images: ${all.length}</li>
</ul>
<strong>Drawer / overlay states per console page</strong>
<ul>${consoleDrawerSummary || "<li>none discovered</li>"}</ul>
<strong>Skipped (no content / 404 / error)</strong>
<ul>${skipList || "<li>none</li>"}</ul>
</div>
${body}
</body></html>`;
  fs.writeFileSync(path.join(OUT, "index.html"), html);

  const summary = {
    capturedAt: new Date().toISOString(),
    totals: { images: all.length, consoleRoutes },
    widths: WIDTHS,
    drawerWidths: DRAWER_WIDTHS,
    themes: ["light", "dark"],
    drawerStates: Object.fromEntries(Object.entries(drawerByRoute).map(([k, v]) => [k, [...v]])),
    skipped,
  };
  fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
}

function recordSkip(area: string, route: string, reason: string) {
  skipped.push({ area, route, reason });
  log(`– skip ${area} ${route} (${reason})`);
}
function log(s: string) {
  // eslint-disable-next-line no-console
  console.log(s);
}

// ── Main ──────────────────────────────────────────────────────────────────────

let browser: import("playwright").Browser;

async function main() {
  // Comma list, default all: marketing,docs,console,drawers,references.
  const areas = new Set(
    (process.env.AUDIT_AREAS ?? "marketing,sections,docs,console,drawers,references")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  ensureDir(OUT);
  log(`Output: ${OUT}`);
  log(`Web: ${WEB}   Docs: ${DOCS}   Areas: ${[...areas].join(", ")}`);

  if (areas.has("references")) await fetchReferences();

  browser = await chromium.launch();

  if (areas.has("marketing")) {
    // Marketing — default theme (no toggle on marketing), all widths.
    await captureBase("marketing", WEB, MARKETING_ROUTES, ["light"], WIDTHS);
  }

  if (areas.has("sections")) {
    // Marketing — per-section detail shots so nothing scroll-revealed is missed.
    await captureSections("marketing", WEB, MARKETING_ROUTES, ["light"], WIDTHS);
  }

  if (areas.has("docs")) {
    // Docs — landing ONLY, light + dark, all widths.
    await captureBase("docs", DOCS, ["/docs"], ["light", "dark"], WIDTHS);
  }

  if (areas.has("console")) {
    // Console — base pages (light + dark, all widths) incl. discovered detail pages.
    const dynamic = await discoverDynamic();
    if (dynamic.length) log(`Discovered dynamic console pages: ${dynamic.join(", ")}`);
    await captureBase("console", WEB, [...CONSOLE_ROUTES, ...dynamic], ["light", "dark"], WIDTHS);
  }

  if (areas.has("drawers")) {
    // Console — drawer / overlay states (subset of widths, both themes).
    for (const theme of ["light", "dark"] as Theme[]) {
      await captureDrawers(theme, DRAWER_WIDTHS);
    }
  }

  await browser.close();

  buildIndex();
  log(`\nDone. ${shots.length} new shots this run, ${skipped.length} skipped → ${OUT}/index.html`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  try {
    if (browser) browser.close();
  } catch {
    /* ignore */
  }
  buildIndex();
  process.exit(1);
});
