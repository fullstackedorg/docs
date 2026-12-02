/**
 * @fullstacked/docs build - `docs build [path] [-o dir]`: a static site of a folder's Markdown
 * for any static host (GitHub Pages). Every document becomes a pre-rendered page at a clean
 * URL (see app/site.ts), with its Markdown next to it for in-place navigation; the folder's
 * other files are copied; the viewer's script and styles go to `_docs/`. Plain Node.js: no
 * bundler and no FullStacked runtime at build time.
 */

import fs from "node:fs";
import path from "node:path";
import katex from "katex";
import { comparePaths, isMarkdown, type DocFile } from "../app/docs.ts";
import { createSiteMap, fileOf, type SiteData } from "../app/site.ts";
import type { KatexLike } from "../src/markdown/math.ts";
import { pageHtml, renderDocument, summarize } from "./page.ts";
import { cnameUrl, detectRepo, jekyllConfig } from "./repo.ts";

/** The prebuilt viewer of built sites (scripts/build.ts). */
const WEB = path.resolve(import.meta.dirname, "../app/web");
/** Never published: dependencies, Jekyll's own files. Dot and underscore entries neither. */
const SKIP = new Set(["node_modules", "Gemfile", "Gemfile.lock"]);
const MARKER = "_docs";

export const BUILD_HELP = `Usage:
  docs build [path] [options]

Builds a static site of the Markdown documents of a folder (default "."), for GitHub Pages or
any static host: one pre-rendered page per document at a clean URL (guide/intro.md is served
at /guide/intro, guide/index.md or guide/README.md at /guide/), rendered like the docs CLI.

Options:
  -o, --out <dir>      Output folder (default _site); replaced if it holds a previous build
  --url <url>          Public URL of the site, for canonical links and the sitemap
                       (default https://<CNAME>/ when the folder has a CNAME file)
  --base <path>        Path of the site on its host (default: the path of --url, else /)
  --title <text>       Site title (default: _config.yml's title, else the first heading)
  --description <text> Site description (default: _config.yml's description)
  --repo <url>         Blob URL of the repository root, for "Edit" and links to files outside
                       the folder (default: from GitHub Actions or git, e.g.
                       https://github.com/owner/repo/blob/main/)
`;

interface Options {
    dir: string;
    out: string;
    url?: string;
    base?: string;
    title?: string;
    description?: string;
    repo?: string;
}

function fail(message: string): never {
    console.error(`docs build: ${message}`);
    process.exit(1);
}

function parse(argv: string[]): Options {
    const opts: Partial<Options> = {};
    const flags: Record<string, keyof Options> = {
        "-o": "out",
        "--out": "out",
        "--url": "url",
        "--base": "base",
        "--title": "title",
        "--description": "description",
        "--repo": "repo",
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]!;
        if (arg === "-h" || arg === "--help") {
            process.stdout.write(BUILD_HELP);
            process.exit(0);
        }
        const [flag, inline] = arg.startsWith("--") ? arg.split(/=(.*)/s) : [arg];
        const key = flags[flag!];
        if (key) {
            const value = inline ?? argv[++i];
            if (value === undefined) fail(`${flag} needs a value`);
            opts[key] = value;
        } else if (arg.startsWith("-")) fail(`unknown option ${arg} (docs build --help)`);
        else if (opts.dir === undefined) opts.dir = arg;
        else fail("one path at most (docs build --help)");
    }
    return { ...opts, dir: path.resolve(opts.dir ?? "."), out: path.resolve(opts.out ?? "_site") };
}

/** Markdown documents and other files of the folder, relative, sorted. */
function walk(dir: string, out: string): { docs: string[]; files: string[] } {
    const docs: string[] = [];
    const files: string[] = [];
    const visit = (rel: string): void => {
        const abs = path.join(dir, rel);
        if (abs === out) return;
        for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
            if (e.name.startsWith(".") || e.name.startsWith("_") || SKIP.has(e.name)) continue;
            const p = rel ? `${rel}/${e.name}` : e.name;
            if (e.isDirectory()) visit(p);
            else if (e.isFile()) (isMarkdown(p) ? docs : files).push(p);
        }
    };
    visit("");
    return { docs: docs.sort(comparePaths), files };
}

/** Empties `out`, refusing anything that is not a previous build (or empty). */
function prepareOut(out: string, dir: string): void {
    if (dir === out || dir.startsWith(out + path.sep)) fail(`${out} contains the documents`);
    if (fs.existsSync(out)) {
        const entries = fs.readdirSync(out);
        if (entries.length && !entries.includes(MARKER)) {
            fail(`${out} is not empty and holds no previous build: pick another --out`);
        }
        fs.rmSync(out, { recursive: true, force: true });
    }
    fs.mkdirSync(out, { recursive: true });
}

function write(file: string, contents: string | Buffer): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
}

function normalizeBase(base: string): string {
    const trimmed = base.replace(/^\/+|\/+$/g, "");
    return trimmed ? `/${trimmed}/` : "/";
}

export function build(argv: string[]): void {
    const opts = parse(argv);
    if (!fs.statSync(opts.dir, { throwIfNoEntry: false })?.isDirectory()) {
        fail(`${opts.dir} is not a folder`);
    }
    if (!fs.existsSync(path.join(WEB, "docs.js"))) fail(`the site viewer is not built (${WEB})`);
    const t0 = performance.now();
    const { docs, files } = walk(opts.dir, opts.out);
    if (!docs.length) fail(`no Markdown documents in ${opts.dir}`);

    const config = jekyllConfig(opts.dir);
    let url = opts.url ?? cnameUrl(opts.dir);
    if (url && !url.endsWith("/")) url += "/";
    const base = normalizeBase(opts.base ?? (url ? new URL(url).pathname : "/"));
    const sources = new Map(docs.map((d) => [d, fs.readFileSync(path.join(opts.dir, d), "utf-8")]));
    const repo = detectRepo(opts.dir, opts.repo);
    const k = katex as unknown as KatexLike;

    // Titles first (the page list of every page), with a map that knows every page.
    const draft: SiteData = { title: "", description: "", base, url, repo, pages: [] };
    draft.pages = docs.map((d) => ({ path: d, title: "" }));
    const draftMap = createSiteMap(draft);
    const rendered = docs.map((d) => {
        const html = renderDocument(sources.get(d)!, d, { katex: k, map: draftMap, base });
        const { title, description } = summarize(html);
        return { path: d, html, title: title ?? d.replace(/\.(?:md|markdown)$/i, ""), description };
    });
    const home = rendered.find((r) => draftMap.urlOf(r.path) === "");
    const site: SiteData = {
        ...draft,
        title: opts.title ?? config.title ?? home?.title ?? path.basename(opts.dir),
        description: opts.description ?? config.description ?? home?.description ?? "",
        pages: rendered.map((r) => ({ path: r.path, title: r.title })),
    };
    const map = createSiteMap(site);
    const list: DocFile[] = site.pages.map((p) => ({ ...p, version: "" }));

    prepareOut(opts.out, opts.dir);
    for (const r of rendered) {
        const page = { ...r, source: sources.get(r.path)! };
        write(
            path.join(opts.out, fileOf(map.urlOf(r.path))),
            pageHtml({ site, map, files: list, page })
        );
        write(path.join(opts.out, r.path), page.source);
    }
    for (const f of files) {
        write(path.join(opts.out, f), fs.readFileSync(path.join(opts.dir, f)));
    }
    write(path.join(opts.out, "404.html"), pageHtml({ site, map, files: list, page: null }));
    fs.cpSync(WEB, path.join(opts.out, MARKER), { recursive: true });
    // Served as is: no Jekyll processing of a site that has _docs/.
    write(path.join(opts.out, ".nojekyll"), "");
    if (url) {
        const entries = rendered.map((r) => `  <url><loc>${url}${map.urlOf(r.path)}</loc></url>`);
        write(
            path.join(opts.out, "sitemap.xml"),
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`
        );
    }

    const ms = Math.round(performance.now() - t0);
    console.log(
        `Built ${docs.length} pages and ${files.length} files of ${opts.dir} in ${ms} ms\n` +
            `  -> ${opts.out} (base ${base}${url ? `, ${url}` : ""}${repo ? `, ${repo.blob}${repo.prefix}` : ""})`
    );
}
