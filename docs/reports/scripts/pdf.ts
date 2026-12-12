// Build <sprint>/main.pdf: write build/identity.tex, then XeLaTeX until references settle (the
// later passes fill page numbers and the contents until they settle).
//
//   bun run pdf 01
//
// Needs xelatex on PATH: MiKTeX or TeX Live on Windows, MacTeX on macOS.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { loadSprint } from "./lib/sprint.ts";

const sprint = await loadSprint(process.argv[2]);

const run = (cmd: string, args: string[]) =>
  spawnSync(cmd, args, { cwd: sprint.dir, encoding: "utf-8", stdio: "pipe" });

const identity = spawnSync(
  process.execPath,
  [path.join(import.meta.dirname, "identity.ts"), sprint.dir],
  { stdio: "inherit" }
);

if (identity.status !== 0) {
  process.exit(identity.status ?? 1);
}

// Run until the labels settle: the contents and the page references move
// when an earlier pass changes the length of the front matter. A pass counts
// as settled only when .aux and .toc are byte-identical to the previous pass
// (at most 8 passes), so a page number can never be one pass stale.
const snapshot = () =>
  ["aux", "toc"]
    .map((ext) => {
      try {
        return readFileSync(path.join(sprint.dir, `main.${ext}`), "utf-8");
      } catch {
        return "";
      }
    })
    .join("|--|");

let before = snapshot();

for (let pass = 1; pass <= 8; pass += 1) {
  const xe = run("xelatex", [
    "-interaction=nonstopmode",
    "-file-line-error",
    "main.tex",
  ]);

  if (xe.error) {
    throw new Error(`xelatex not found on PATH (${xe.error.message})`);
  }

  if (xe.status !== 0) {
    const tail = readFileSync(path.join(sprint.dir, "main.log"), "utf-8")
      .split(/\r?\n/u)
      .slice(-40);

    console.error(tail.join("\n"));
    console.error(
      `xelatex pass ${pass} failed; full log: ${path.join(sprint.dir, "main.log")}`
    );
    process.exit(1);
  }

  const after = snapshot();
  const log = readFileSync(path.join(sprint.dir, "main.log"), "utf-8");

  const asksRerun =
    /Rerun to get|Label\(s\) may have changed|Rerun LaTeX/u.test(log);

  if (pass >= 2 && after === before && !asksRerun) {
    console.log(`references settled after ${pass} passes`);
    break;
  }

  before = after;
}

console.log(
  `${path.join(sprint.dir, "main.pdf")} built; check it with bun run check-report ${sprint.name}`
);
