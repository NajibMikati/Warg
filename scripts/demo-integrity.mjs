import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://trywarg.vercel.app";
const RUN_ID = "loom-2026-06-07212222-7aek"; // tampered: broke at step 6 of 8
const OUT = path.resolve("demo-artifacts");
const SHOTS = path.join(OUT, "screenshots");
const VIDEO = path.join(OUT, "video");
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VIDEO, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
async function shot(page, name) {
  n += 1;
  const file = path.join(SHOTS, `${String(n).padStart(2, "0")}-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log("shot:", file);
}

const run = async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
    recordVideo: { dir: VIDEO, size: { width: 1600, height: 1000 } },
  });
  const page = await context.newPage();

  // 1) Runs list — All view, tampered runs show red "broke at step N"
  await page.goto(`${BASE}/console/monitor/runs`, { waitUntil: "networkidle" });
  await page.getByText(/broke at step/i).first().waitFor({ timeout: 30000 });
  await sleep(1200);
  await shot(page, "runs-list-all");

  // 2) Tampered filter — isolate the broken runs
  await page.getByRole("radio", { name: "Tampered", exact: true }).click();
  await sleep(1200);
  await shot(page, "runs-list-tampered-filter");

  // 3) Click a tampered run row -> side rail peek opens
  const row = page.locator(`#run-row-${RUN_ID}`);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await page.getByText(/Chain broke at step/i).first().waitFor({ timeout: 15000 });
  await sleep(1200);
  await shot(page, "run-rail-peek");

  // 4) Open the full run detail view
  await page.goto(`${BASE}/console/monitor/runs/${RUN_ID}`, { waitUntil: "networkidle" });
  await page.getByText(/Chain broke at step 6/i).first().waitFor({ timeout: 30000 });
  await sleep(1500);
  await shot(page, "run-detail-verdict-timeline");

  // 5) Select a VERIFIED step (step 5) -> shows inputs/outcomes + a green Verified
  //    verdict, establishing the per-step evidence the chain protects.
  await page.getByText("Applied store credit of $24.00").first().click();
  await sleep(1500);
  await shot(page, "verified-step-detail");

  // 6) Select the BROKEN step (step 6) -> Tampered verdict, broken-linkage reason,
  //    received/returned data, and the red causal link where the hash chain breaks.
  await page.getByText("chain broke here").first().click();
  await sleep(1500);
  await shot(page, "broken-step-detail");

  // 7) Reveal the raw payload on the broken step + keep it focused (final frame).
  await page.locator("text=chain broke here").first().scrollIntoViewIfNeeded();
  const showRaw = page.locator("aside").getByRole("button", { name: /Show raw/i });
  const rawCount = await showRaw.count();
  if (rawCount > 0) {
    await showRaw.last().click(); // Returned block
    await sleep(1000);
  }
  await shot(page, "broken-step-raw-focus");

  await sleep(600);
  await context.close();
  await browser.close();

  // rename the recorded video
  const vids = fs.readdirSync(VIDEO).filter((f) => f.endsWith(".webm"));
  if (vids[0]) {
    const final = path.join(VIDEO, "integrity-walkthrough.webm");
    fs.renameSync(path.join(VIDEO, vids[0]), final);
    console.log("video:", final);
  }
  console.log("DONE");
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
