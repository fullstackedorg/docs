#!/usr/bin/env node
/**
 * @fullstacked/docs - `docs [path]`: opens a folder's (or one file's) Markdown in the browser
 * with the FullStacked docs renderer, re-rendered whenever a file changes.
 *
 * A FullStacked context only sees its own directory, and serves its page from `<root>/out`.
 * So the CLI makes a throwaway workspace in the temp directory:
 *
 *   out/      -> the prebuilt viewer (app/out of this package)
 *   docs/     -> the folder to browse
 *   launch.js    runs the workspace as a context and opens it
 *
 * and runs `fullstacked --file launch.js` from there, in this process. The workspace (links
 * only, never what they point to) is removed on exit.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PKG_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(PKG_DIR, "package.json"), "utf-8"));

const HELP = `Usage:
  docs [path] [options]
  docs build [path] [options]   static site of the documents (docs build --help)

Opens the Markdown documents of a folder (default ".") or one Markdown file in the browser,
rendered like the FullStacked Cloud Console renders them (GitHub alerts, highlighted code,
Mermaid diagrams, KaTeX formulas, live UI snippets). Edits re-render within a second.

Options:
  --port <n>     First port to try (default 9000)
  -n, --no-open  Serve without opening the browser (open the printed URL yourself)
  -v, --version  Print the version
  -h, --help     Print this help
`;

function fail(message) {
    console.error(`docs: ${message}`);
    process.exit(1);
}

function parseArgs(argv) {
    const opts = { target: null, port: null, noOpen: false };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "-h" || arg === "--help") {
            process.stdout.write(HELP);
            process.exit(0);
        } else if (arg === "-v" || arg === "--version") {
            console.log(pkg.version);
            process.exit(0);
        } else if (arg === "-n" || arg === "--no-open") opts.noOpen = true;
        else if (arg === "--port" || arg.startsWith("--port=")) {
            const value = arg.includes("=") ? arg.slice(7) : argv[++i];
            if (!/^\d+$/.test(value ?? "")) fail("--port needs a number");
            opts.port = value;
        } else if (arg.startsWith("-")) fail(`unknown option ${arg} (docs --help)`);
        else if (opts.target === null) opts.target = arg;
        else fail("one path at most (docs --help)");
    }
    return opts;
}

/** The FullStacked CLI script: FULLSTACKED_CLI, else the `fullstacked` package nearest to us. */
function findFullstacked() {
    if (process.env.FULLSTACKED_CLI) return path.resolve(process.env.FULLSTACKED_CLI);
    for (let dir = PKG_DIR; ; dir = path.dirname(dir)) {
        const candidate = path.join(dir, "node_modules", "fullstacked", "index.js");
        if (fs.existsSync(candidate)) return candidate;
        if (path.dirname(dir) === dir) break;
    }
    return fail("the fullstacked package is missing: reinstall @fullstacked/docs");
}

/** A directory link that needs no privileges on Windows (junction). */
function linkDir(target, at) {
    fs.symlinkSync(target, at, process.platform === "win32" ? "junction" : "dir");
}

if (process.argv[2] === "build") {
    const { build } = await import("../dist/build-site.js");
    build(process.argv.slice(3));
    process.exit(0);
}

const opts = parseArgs(process.argv.slice(2));
const target = path.resolve(opts.target ?? ".");
let stat;
try {
    stat = fs.statSync(target);
} catch {
    fail(`${target} does not exist`);
}
const root = stat.isDirectory() ? target : path.dirname(target);
const file = stat.isDirectory() ? "" : path.basename(target);

const viewer = path.join(PKG_DIR, "app", "out");
if (!fs.existsSync(path.join(viewer, "index.html"))) {
    fail(`the viewer is not built (${viewer}): run npm run build in @fullstacked/docs`);
}
const cli = findFullstacked();

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "fullstacked-docs-"));
// rmSync removes the links themselves, it never follows them into the folder or the package.
process.on("exit", () => fs.rmSync(workspace, { recursive: true, force: true }));
linkDir(viewer, path.join(workspace, "out"));
linkDir(root, path.join(workspace, "docs"));

const env = { DOCS_TITLE: path.basename(root) || root, DOCS_FILE: file };
fs.writeFileSync(
    path.join(workspace, "launch.js"),
    `import run from "fullstacked/run";\n` +
        `const ctx = await run({ directory: ".", env: ${JSON.stringify(env)} });\n` +
        `globalThis.fullstacked.open(ctx);\n`
);

console.log(`Docs of ${root}${file ? ` (${file})` : ""}`);
process.chdir(workspace);
// The FullStacked CLI reads its arguments from process.argv and only answers to `fullstacked`.
process.argv = [
    process.argv[0],
    "fullstacked",
    ...(opts.port ? ["--port", opts.port] : []),
    ...(opts.noOpen ? ["--no-open"] : []),
    "--file",
    "launch.js",
];
await import(pathToFileURL(cli).href);
