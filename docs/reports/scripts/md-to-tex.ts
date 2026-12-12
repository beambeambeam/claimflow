// Convert the working-tree Markdown documents a report lists under localDocs
// into LaTeX, for documents that are not on GitHub yet (render-docs captures
// only what GitHub serves). Headings, paragraphs, lists, tables, code blocks
// and quotes are kept; HTML comments are dropped.
//
//   bun run md-to-tex 03          every localDocs entry
//   bun run md-to-tex 03 defects  just that one
//
// Output: <sprint>/content/data/md-<name>.tex, headed by the file, the commit
// of the working tree, and whether the file differs from that commit.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { ROOT } from "./lib/paths.ts";
import { loadSprint } from "./lib/sprint.ts";

// Characters Times New Roman and Courier New lack, in ASCII.
const ASCII: [RegExp, string][] = [
  [/฿/gu, "THB "],
  [/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]️?/gu, ""],
  [/›/gu, ">"],
  [/ /gu, " "],
];

const asciify = (text: string) => {
  let result = text;

  for (const [re, to] of ASCII) {
    result = result.replace(re, to);
  }

  return result;
};

// Private markers in the text while a line is converted. They are built from
// code points so that the regular expressions below carry no control character.
const CODE_OPEN = String.fromCodePoint(0x10);
const CODE_CLOSE = String.fromCodePoint(0x11);
const LINK_REF_OPEN = String.fromCodePoint(3);
const LINK_REF_CLOSE = String.fromCodePoint(4);

const CODE_SPAN_SPLIT = new RegExp(
  `(?<span>${CODE_OPEN}\\d+${CODE_CLOSE})`,
  "u"
);

const CODE_SPAN_REF = new RegExp(`${CODE_OPEN}(?<n>\\d+)${CODE_CLOSE}`, "gu");

const LINK_REF = new RegExp(
  `${LINK_REF_OPEN}(?<f>f-\\d+)${LINK_REF_CLOSE}`,
  "gu"
);

const escape = (text: string) =>
  asciify(text)
    .replaceAll("\\", "\u0000")
    .replaceAll(/[&%_#${}]/gu, (c) => `\\${c}`)
    .replaceAll("~", String.raw`\textasciitilde{}`)
    .replaceAll("^", String.raw`\textasciicircum{}`)
    .replaceAll("\u0000", String.raw`\textbackslash{}`)
    .replaceAll("<", String.raw`\textless{}`)
    .replaceAll(">", String.raw`\textgreater{}`);

// Code may break after these and between camelCase parts, so long names
// (Go test names, paths) wrap inside narrow cells.
const code = (text: string) =>
  String.raw`\texttt{${escape(text)
    .replaceAll(/(?<ch>[/.,=:-]|\\_)/gu, String.raw`$<ch>\allowbreak{}`)
    .replaceAll(/(?<ch>[a-z0-9])(?=[A-Z])/gu, String.raw`$<ch>\allowbreak{}`)
    // A full 40-character SHA may break every 10 characters.
    .replaceAll(
      /(?<=\b(?:[0-9a-f]{10})*)(?<chunk>[0-9a-f]{10})(?=[0-9a-f]{10})/gu,
      String.raw`$<chunk>\allowbreak{}`
    )}}`;

// The longest piece of a cell that cannot break, in characters.
const longestPiece = (text: string) =>
  Math.max(
    0,
    ...text
      .split(/(?<span>`[^`]*`)/u)
      // Code breaks where code() allows it; prose only at spaces and slashes.
      // Punctuation next to a code span stays glued to it, as in "(`abc`)".
      .map((part) =>
        part.startsWith("`")
          ? part
              .slice(1, -1)
              .replaceAll(/(?<ch>[a-z0-9])(?=[A-Z])/gu, "$<ch> ")
              .replaceAll(/[/.,=:]/gu, " ")
          : part.replaceAll("*", "").replaceAll("/", " ")
      )
      .join("")
      .split(/\s+/u)
      // Capitals are wider than the average character.
      .map((w) => w.length + 0.4 * (w.match(/[A-Z]/gu)?.length ?? 0))
  );

const inline = (input: string): string => {
  // A line break inside a table cell is a space: the cell wraps by itself.
  const spans: string[] = [];

  const text = input
    .replaceAll(/<br\s*\/?>/gu, " ")
    // Code spans are set aside so that bold and italics can wrap them.
    .replaceAll(/`[^`]*`/gu, (m) => {
      spans.push(m);

      return `\u0010${spans.length - 1}\u0011`;
    })
    .replaceAll(String.raw`\*`, "\u0012")
    .replaceAll(/\*\*(?<bold>.+?)\*\*/gu, "\u0005$<bold>\u0006");

  const parts = text
    .split(CODE_SPAN_SPLIT)
    .map((p) =>
      p.replaceAll(CODE_SPAN_REF, (_, n: string) => spans[Number(n)] ?? "")
    );

  return parts
    .map((part) => {
      if (part.startsWith("`") && part.endsWith("`") && part.length > 1) {
        return code(part.slice(1, -1));
      }

      let t = part.replaceAll(
        /\[(?<label>[^\]]*)\]\(#(?<f>f-\d+)-test-results\)/gu,
        (_, label: string, f: string) => `\u0001${label}\u0002\u0003${f}\u0004`
      );

      t = t.replaceAll(
        /\[(?<label>[^\]]*)\]\((?<url>[^)]*)\)/gu,
        "\u0001$<label>\u0002"
      );
      t = escape(t);
      t = t
        .replaceAll("\u0005", String.raw`\textbf{`)
        .replaceAll("\u0006", "}")
        .replaceAll("\u0012", "*")
        .replaceAll(
          /(?<![\w*])\*(?<em>[^*\s][^*]*)\*(?![\w*])/gu,
          String.raw`\emph{$<em>}`
        )
        .replaceAll("\u0001", "")
        .replaceAll("\u0002", "")
        .replaceAll(LINK_REF, String.raw` (p.~\pageref{tr:$<f>})`)
        // "Feature/responsibility" or "`DRAFT`/`RETURNED`" may break after the
        // slash, and "VALID_TRANSITION" after the underscore.
        .replaceAll(/\/(?!\s)/gu, String.raw`/\allowbreak{}`)
        .replaceAll("\\_", String.raw`\_\allowbreak{}`);

      return t;
    })
    .join("");
};

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/u, "")
    .replace(/\|$/u, "")
    .split(/(?<!\\)\|/u)
    .map((c) => c.trim());

// Split a Markdown cell at "; " outside code spans into pieces of about
// `max` characters, so that no piece cuts a code span in two.
const splitCell = (cell: string, max: number): string[] => {
  if (cell.length <= max) {
    return [cell];
  }

  const items: string[] = [];
  let current = "";
  let inCode = false;

  for (let i = 0; i < cell.length; i += 1) {
    const ch = cell[i] ?? "";

    if (ch === "`") {
      inCode = !inCode;
    }

    if (!inCode && ch === ";" && cell[i + 1] === " ") {
      items.push(`${current};`);
      current = "";
      i += 1;
      continue;
    }

    current += ch;
  }

  items.push(current);

  const chunks: string[] = [];

  for (const item of items) {
    const last = chunks.length - 1;

    if (last >= 0 && (chunks[last]?.length ?? 0) + item.length < max) {
      chunks[last] += ` ${item}`;
    } else {
      chunks.push(item);
    }
  }

  return chunks;
};

const table = (rows: string[][], lead = "") => {
  const n = Math.max(...rows.map((r) => r.length));

  const len = Array.from({ length: n }, (_, i) =>
    rows.reduce((a, r) => a + (r[i]?.length ?? 0), 0)
  );

  // The traceability matrix: the Actual test column carries the test names, so
  // it gets double weight; Sprint and Final version are short.
  const adjust = (h: string) => {
    if (n < 9) {
      return 1;
    }

    if (h === "Actual test") {
      return 2.2;
    }

    return /^(?:Sprint|Sprint version|Final version)$/u.test(h) ? 0.55 : 1;
  };

  const weight = len.map(
    (l, i) =>
      Math.max(l / rows.length, 6) ** (n >= 9 ? 0.45 : 0.6) *
      adjust(rows[0]?.[i] ?? "")
  );

  const total = weight.reduce((a, b) => a + b, 0);
  const width = 0.98 - 0.012 * n;

  // Each column is at least as wide as its longest unbreakable piece (about
  // 0.0085 of the line per bold scriptsize character); the rest goes by weight.
  const min = Array.from({ length: n }, (_, i) =>
    Math.min(
      n >= 9 ? 0.11 : 0.3,
      (n >= 9 ? 0.0068 : 0.0095) *
        Math.max(...rows.map((r) => longestPiece(r[i] ?? "")))
    )
  );

  const share = weight.map((w) => (width * w) / total);
  const fixed = share.map((s, i) => s < min[i]);

  const spare =
    width - share.reduce((a, _s, i) => a + (fixed[i] ? min[i] : 0), 0);

  const free = weight.reduce((a, w, i) => a + (fixed[i] ? 0 : w), 0);

  const raw = weight.map((w, i) =>
    fixed[i] ? min[i] : Math.max(min[i], (spare * w) / free)
  );

  // Never wider than the line: scale every column down if the minimums add up past it.
  const sum = raw.reduce((a, b) => a + b, 0);

  // The ten-column traceability matrix has fixed widths: the Actual test
  // column carries long file and test names; Sprint and the versions are short.
  const fixed10: [RegExp, number][] = [
    [/^Requirement$/u, 0.07],
    [/^Feature\//u, 0.065],
    [/^Sprint(?: \(|$)/u, 0.04],
    [/^AC$/u, 0.07],
    [/^Planned test$/u, 0.09],
    [/^Actual test$/u, 0.215],
    [/^Sprint result$/u, 0.09],
    [/^Sprint version$/u, 0.11],
    [/^Final result$/u, 0.09],
    [/^Final version$/u, 0.07],
  ];

  const preset = Array.from(
    { length: n },
    (_, i) => fixed10.find(([re]) => re.test(rows[0]?.[i] ?? ""))?.[1]
  );

  const useFixed = n === 10 && preset.every((w) => w !== undefined);

  const cols = raw
    .map((w, i) => {
      if (useFixed) {
        return preset[i] ?? w;
      }

      return sum > width ? (w * width) / sum : w;
    })
    .map(
      (w) =>
        String.raw`>{\raggedright\arraybackslash}p{${w.toFixed(3)}\linewidth}`
    )
    .join("");

  const [head = [], ...body] = rows;

  const line = (r: string[]) =>
    `${Array.from({ length: n }, (_, i) => inline(r[i] ?? "")).join(" & ")} \\\\`;

  // Nine or more columns do not fit a portrait line: such a table gets
  // landscape pages, where \linewidth is the long side.
  const wide = n >= 9;

  const headLine = Array.from(
    { length: n },
    (_, i) => String.raw`\textbf{${inline(head[i] ?? "")}}`
  ).join(" & ");

  return [
    ...(wide ? [String.raw`\begin{landscape}`] : []),
    ...(lead === "" ? [] : [lead]),
    String.raw`{\scriptsize\setlength{\tabcolsep}{2pt}\renewcommand{\arraystretch}{1.1}`,
    String.raw`\begin{longtable}{@{}${cols}@{}}`,
    String.raw`\toprule ${headLine} \\ \midrule \endfirsthead`,
    String.raw`\toprule ${headLine} \\ \midrule \endhead`,
    // A row that starts with "(" after \midrule is read as a booktabs trim
    // spec; an empty group in front of it stops that.
    ...body.flatMap((r) => {
      // A row whose Actual test cell is longer than a page would be cut off at
      // the page bottom (longtable cannot split a row), so the cell is carried
      // over several sub-rows, split between its "; " items.
      const at = head.indexOf("Actual test");
      const chunks = at === -1 ? [r[at] ?? ""] : splitCell(r[at] ?? "", 420);

      return chunks.map((chunk, k) => {
        const cellsOut = k === 0 ? [...r] : r.map(() => "");

        cellsOut[at === -1 ? 0 : at] = at === -1 ? (r[0] ?? "") : chunk;
        const text = line(cellsOut);
        const last = k === chunks.length - 1;

        return `${text.startsWith("(") ? "{}" : ""}${text}${last ? " \\midrule" : ""}`;
      });
    }),
    String.raw`\bottomrule\end{longtable}}`,
    ...(wide ? [String.raw`\end{landscape}`] : []),
    "",
  ];
};

// Mermaid blocks become a pointer to the diagram capture of the same name
// (capture-diagrams), drawn after the document when it exists.
let diagrams = 0;
let pendingLead = "";

// Each block reader takes the lines and the index of the current line. When
// the line starts a block of its kind it appends the LaTeX to `out` and
// returns the index of the first line after the block; otherwise undefined.
type BlockReader = (lines: string[], i: number, out: string[]) => number | null;

const lineAt = (lines: string[], i: number) => lines[i] ?? "";

const readMermaid: BlockReader = (lines, start, out) => {
  if (!lineAt(lines, start).startsWith("```mermaid")) {
    return null;
  }

  diagrams += 1;
  let i = start + 1;

  while (i < lines.length && !lineAt(lines, i).startsWith("```")) {
    i += 1;
  }

  out.push(
    String.raw`\par\noindent\textit{[Mermaid diagram ${diagrams}: drawn at full size after this document.]}\par`
  );

  return i + 1;
};

const readCodeBlock: BlockReader = (lines, start, out) => {
  if (!lineAt(lines, start).startsWith("```")) {
    return null;
  }

  const body: string[] = [];
  let i = start + 1;

  while (i < lines.length && !lineAt(lines, i).startsWith("```")) {
    body.push(asciify(lineAt(lines, i)));
    i += 1;
  }

  out.push(String.raw`\begin{codeblock}`, ...body, String.raw`\end{codeblock}`);

  return i + 1;
};

const readHeading: BlockReader = (lines, start, out) => {
  const heading = /^(?<hashes>#{1,6})\s+(?<title>.*)$/u.exec(
    lineAt(lines, start)
  );

  if (!heading) {
    return null;
  }

  const level = heading.groups?.hashes?.length ?? 1;
  const title = heading.groups?.title ?? "";

  const size = ["\\Large", "\\large", "\\normalsize", "\\normalsize"][
    Math.min(level - 1, 3)
  ];

  const label = /^(?<id>F-\d+) test results$/u.exec(title);
  const text = String.raw`\par\medskip{\noindent\bfseries${size} ${inline(title)}\par}\smallskip${label ? String.raw`\phantomsection\label{tr:${(label.groups?.id ?? "").toLowerCase()}}` : ""}`;
  // A heading right above a landscape table goes inside the landscape page.
  let k = start + 1;

  while (k < lines.length && lineAt(lines, k).trim() === "") {
    k += 1;
  }

  if (
    lineAt(lines, k).trim().startsWith("|") &&
    cells(lineAt(lines, k)).length >= 9
  ) {
    pendingLead = text;
  } else {
    out.push(text);
  }

  return start + 1;
};

const readTable: BlockReader = (lines, start, out) => {
  if (!lineAt(lines, start).trim().startsWith("|")) {
    return null;
  }

  const rows: string[][] = [];
  let i = start;

  while (i < lines.length && lineAt(lines, i).trim().startsWith("|")) {
    const r = cells(lineAt(lines, i));

    if (!r.every((c) => /^:?-{2,}:?$/u.test(c))) {
      rows.push(r);
    }

    i += 1;
  }

  out.push(...table(rows, pendingLead));
  pendingLead = "";

  return i;
};

const readList: BlockReader = (lines, start, out) => {
  const first = lineAt(lines, start);

  if (!/^\s*(?:[-*]|\d+\.)\s+/u.test(first)) {
    return null;
  }

  const ordered = /^\s*\d+\./u.test(first);
  const items: string[] = [];
  let i = start;

  while (i < lines.length && lineAt(lines, i).trim() !== "") {
    const l = lineAt(lines, i);
    const item = /^(?<indent>\s*)(?:[-*]|\d+\.)\s+(?<body>.*)$/u.exec(l);

    if (item) {
      const nested = (item.groups?.indent?.length ?? 0) >= 2;
      items.push(
        `${nested ? String.raw`\quad--- ` : ""}${inline(item.groups?.body ?? "")}`
      );
    } else if (items.length > 0) {
      items[items.length - 1] += ` ${inline(l.trim())}`;
    }

    i += 1;
  }

  const env = ordered ? "enumerate" : "itemize";
  out.push(
    String.raw`\begin{${env}}\setlength\itemsep{1pt}`,
    ...items.map((t) => String.raw`\item ${t}`),
    String.raw`\end{${env}}`
  );

  return i;
};

const readQuote: BlockReader = (lines, start, out) => {
  if (!lineAt(lines, start).startsWith(">")) {
    return null;
  }

  const quote: string[] = [];
  let i = start;

  while (i < lines.length && lineAt(lines, i).startsWith(">")) {
    quote.push(lineAt(lines, i).replace(/^>\s?/u, ""));
    i += 1;
  }

  out.push(
    String.raw`\begin{quote}\itshape ${inline(quote.join(" "))}\end{quote}`
  );

  return i;
};

const readBlank: BlockReader = (lines, start, out) => {
  const line = lineAt(lines, start);

  if (line.trim() !== "" && !/^-{3,}$/u.test(line.trim())) {
    return null;
  }

  out.push("");

  return start + 1;
};

const readParagraph: BlockReader = (lines, start, out) => {
  const para: string[] = [];
  let i = start;

  while (
    i < lines.length &&
    lineAt(lines, i).trim() !== "" &&
    !/^(?:#|\||```|>|\s*(?:[-*]|\d+\.)\s)/u.test(lineAt(lines, i))
  ) {
    para.push(lineAt(lines, i));
    i += 1;
  }

  out.push(`${inline(para.join(" "))}\n`);

  return i;
};

const BLOCK_READERS: BlockReader[] = [
  readMermaid,
  readCodeBlock,
  readHeading,
  readTable,
  readList,
  readQuote,
  readBlank,
  readParagraph,
];

const convert = (md: string) => {
  const lines = md
    .replaceAll(/<!--[\s\S]*?-->/gu, "")
    .replaceAll("\r", "")
    .split("\n");

  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    for (const read of BLOCK_READERS) {
      const next = read(lines, i, out);

      if (next !== null) {
        i = next;
        break;
      }
    }
  }

  return out.join("\n");
};

const git = (args: string[]) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf-8" }).trim();

const [sprintArg, ...names] = process.argv.slice(2);
const sprint = await loadSprint(sprintArg);
const docs = sprint.config.localDocs ?? {};
const wanted = names.length > 0 ? names : Object.keys(docs);
const head = git(["rev-parse", "--short", "HEAD"]);

for (const name of wanted) {
  const file = docs[name];

  if (file === undefined) {
    throw new Error(`${name} is not in localDocs`);
  }

  const out = path.join(sprint.data, `md-${name}.tex`);
  const full = path.join(ROOT, file);

  if (!existsSync(full)) {
    console.log(`  ${name}: ${file} does not exist; skipped`);
    continue;
  }

  const tracked = git(["ls-files", file]) !== "";
  const changed = git(["status", "--porcelain", "--", file]) !== "";
  let state = "the committed file";

  if (!tracked) {
    state = "not committed yet";
  } else if (changed) {
    state = "with uncommitted changes";
  } else {
    // Unchanged: the GitHub capture of render-docs is the better copy.
    rmSync(out, { force: true });
    console.log(`  ${name}: ${file} is the committed file; use its capture`);
    continue;
  }

  diagrams = 0;
  const text = convert(readFileSync(full, "utf-8"));
  const diagramCount = diagrams;

  const shots = Array.from({ length: diagramCount }, (_, n) =>
    path.join("figures", "diagrams", `${name}-${n + 1}.png`)
  ).map((f, n) =>
    existsSync(path.join(sprint.dir, f))
      ? String.raw`\diagramfull{${f.replaceAll("\\", "/")}}{\detokenize{${file}}, diagram ${n + 1} of ${diagramCount}}`
      : String.raw`\todo{capture: diagram ${n + 1} of ${file}}`
  );

  const body = [
    `% Generated by scripts/md-to-tex.ts from ${file}. Do not edit.`,
    String.raw`\par\noindent{\small\textbf{Source:} \texttt{${escape(file)}} as merged to \texttt{main} in the documentation PR \docsPR{} (commit \docsCommit{}); converted from Markdown to LaTeX.}\par\smallskip`,
    // Sloppy spacing, so long code spans in prose wrap instead of overflowing.
    String.raw`\begingroup\sloppy`,
    text,
    String.raw`\par\endgroup`,
    ...shots,
  ];

  writeFileSync(out, `${body.join("\n")}\n`);
  console.log(
    `  ${name}: ${file} -> ${path.relative(sprint.dir, out)} (${state}, working tree at ${head})`
  );
}
