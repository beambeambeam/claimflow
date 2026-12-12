// Capture public GitHub pages other than pull request reviews: Actions runs,
// releases, and issue comments. The targets live in the sprint's
// report.config.ts as `githubPages`. Logged out, at device scale 2, so text
// stays sharp at full text width.
//
//   bun run capture-github 03            everything
//   bun run capture-github 03 ci-run     just those names
//
// Each target is a path under the repository URL and either a CSS selector
// (the element plus a margin is captured) or none (the top of the page, at
// most `height` CSS pixels).
//
// Output: <sprint>/figures/github/<name>.png.
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

import { launch, pad, pageBox } from "./lib/browser.ts";
import { REPO } from "./lib/github.ts";
import { loadSprint } from "./lib/sprint.ts";

const PAD = 16;

const [sprintArg, ...names] = process.argv.slice(2);
const sprint = await loadSprint(sprintArg);

const targets = (sprint.config.githubPages ?? []).filter(
  (t) => names.length === 0 || names.includes(t.name)
);

if (targets.length === 0) {
  throw new Error("no githubPages selected in report.config.ts");
}

const out = path.join(sprint.figures, "github");

mkdirSync(out, { recursive: true });

const browser = await launch();

const page = await browser.newPage({
  deviceScaleFactor: 2,
  viewport: { height: 1100, width: 1280 },
});

for (const { name, path: urlPath, selector, height = 1100 } of targets) {
  await page.goto(`${REPO}${urlPath}`, {
    timeout: 60_000,
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(2500);
  const target = path.join(out, `${name}.png`);

  if (selector === undefined) {
    await page.screenshot({
      clip: { height, width: 1280, x: 0, y: 0 },
      fullPage: true,
      path: target,
    });
  } else {
    const element = await page.waitForSelector(selector, { timeout: 30_000 });

    await element.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const box = await pageBox(page, element);

    if (!box) {
      console.log(`  ${pad(name, 30)} SKIPPED: ${selector} has no box`);
      continue;
    }

    await page.screenshot({
      clip: {
        height: box.height + PAD * 2,
        width: box.width + PAD * 2,
        x: Math.max(box.x - PAD, 0),
        y: Math.max(box.y - PAD, 0),
      },
      fullPage: true,
      path: target,
    });
  }

  const kb = Math.floor(statSync(target).size / 1024);
  console.log(`  ${pad(`${name}.png`, 30)} ${String(kb).padStart(5)} KB`);
}

await browser.close();
