import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://trywarg.vercel.app";
const RUN_ID = "loom-2026-06-07212222-7aek";
const OUT = path.resolve("demo-artifacts");
const VIDEO = path.join(OUT, "video-raw");
fs.mkdirSync(VIDEO, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Injected before every document: a fake macOS-style cursor + click ripple that
// we drive from Node so the recording shows visible, smooth pointer motion.
const CURSOR_INIT = `
window.__cur = { x: window.innerWidth/2, y: window.innerHeight/2 };
window.__cursor = {
  ensure() {
    if (document.getElementById('__demo_cursor')) return;
    const root = document.documentElement;
    const c = document.createElement('div');
    c.id = '__demo_cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));will-change:transform;';
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><path d="M6 3 L6 22 L11 17.5 L14.2 24.5 L17.4 23 L14.2 16 L21 16 Z" fill="white" stroke="#1a1a1a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    root.appendChild(c);
    this._el = c;
    this._apply();
  },
  _apply() {
    const c = document.getElementById('__demo_cursor');
    if (c) c.style.transform = 'translate(' + window.__cur.x + 'px,' + window.__cur.y + 'px)';
  },
  moveTo(x, y, dur) {
    this.ensure();
    return new Promise((resolve) => {
      const sx = window.__cur.x, sy = window.__cur.y;
      const dx = x - sx, dy = y - sy;
      const t0 = performance.now();
      const ease = (t) => (t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2);
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const e = ease(p);
        window.__cur.x = sx + dx*e;
        window.__cur.y = sy + dy*e;
        this._apply();
        if (p < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
  },
  click() {
    this.ensure();
    const c = document.getElementById('__demo_cursor');
    if (c) { c.animate([{transform:c.style.transform+' scale(1)'},{transform:c.style.transform+' scale(.82)'},{transform:c.style.transform+' scale(1)'}],{duration:220}); }
    const r = document.createElement('div');
    r.style.cssText = 'position:fixed;left:'+(window.__cur.x-6)+'px;top:'+(window.__cur.y-6)+'px;width:12px;height:12px;border-radius:50%;border:2px solid rgba(56,132,255,.9);background:rgba(56,132,255,.18);z-index:2147483646;pointer-events:none;';
    document.documentElement.appendChild(r);
    r.animate([{transform:'scale(1)',opacity:.9},{transform:'scale(4.2)',opacity:0}],{duration:520,easing:'ease-out'}).onfinish=()=>r.remove();
  },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.__cursor.ensure());
`;

const run = async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    recordVideo: { dir: VIDEO, size: { width: 1600, height: 1000 } },
  });
  await context.addInitScript(CURSOR_INIT);
  const page = await context.newPage();

  const ensure = () => page.evaluate(() => window.__cursor.ensure());
  const moveToXY = async (x, y, dur = 750) => {
    await page.evaluate(async ([x, y, d]) => { window.__cursor.ensure(); await window.__cursor.moveTo(x, y, d); }, [x, y, dur]);
  };
  const moveToEl = async (locator, dur = 800) => {
    const box = await locator.boundingBox();
    if (!box) throw new Error("no box");
    await moveToXY(box.x + box.width / 2, box.y + box.height / 2, dur);
  };
  const clickFx = async () => { await page.evaluate(() => window.__cursor.click()); await sleep(260); };

  // ── Runs list ──
  await page.goto(`${BASE}/console/monitor/runs`, { waitUntil: "networkidle" });
  await page.getByText(/broke at step/i).first().waitFor({ timeout: 30000 });
  await ensure();
  await sleep(1400);

  // Tampered filter
  const tampered = page.getByRole("radio", { name: "Tampered", exact: true });
  await moveToEl(tampered);
  await clickFx();
  await tampered.click();
  await sleep(1200);

  // Select tampered run row -> rail
  const row = page.locator(`#run-row-${RUN_ID}`);
  await moveToEl(row);
  await clickFx();
  await row.click();
  await page.getByText(/Chain broke at step/i).first().waitFor({ timeout: 15000 });
  await sleep(1400);

  // Open run -> detail
  const openLink = page.getByRole("link", { name: /Open run/i });
  await moveToEl(openLink);
  await clickFx();
  await openLink.click();
  await page.getByText(/Chain broke at step 6/i).first().waitFor({ timeout: 30000 });
  await sleep(1500);

  // Verified step (step 5)
  const verified = page.getByText("Applied store credit of $24.00").first();
  await moveToEl(verified);
  await clickFx();
  await verified.click();
  await sleep(1700);

  // Broken step (step 6)
  const broken = page.getByText("chain broke here").first();
  await moveToEl(broken);
  await clickFx();
  await broken.click();
  await sleep(1700);

  // Show raw on the broken step's Returned block
  const showRaw = page.locator("aside").getByRole("button", { name: /Show raw/i });
  if (await showRaw.count()) {
    await moveToEl(showRaw.last());
    await clickFx();
    await showRaw.last().click();
    await sleep(1900);
  }
  await sleep(900);

  await context.close();
  await browser.close();

  const vids = fs.readdirSync(VIDEO).filter((f) => f.endsWith(".webm"));
  if (vids[0]) {
    const final = path.join(VIDEO, "cursor-capture.webm");
    fs.renameSync(path.join(VIDEO, vids[0]), final);
    console.log("raw video:", final);
  }
  console.log("DONE");
};

run().catch((e) => { console.error(e); process.exit(1); });
