/**
 * @fullstacked/docs - Build:
 *
 * - app/out: the viewer of the `docs` CLI, bundled by the FullStacked CLI for production
 * - app/web: the viewer of sites built by `docs build`, bundled by esbuild (code splitting:
 *   Mermaid and KaTeX load when a page needs them)
 * - dist/: the Node.js entry points of the renderer (bundlers read the TypeScript sources) and
 *   `docs build` itself (dist/build-site.js)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
const deps = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)];

/** KaTeX styles and fonts, linked on demand (the FullStacked bundler has no font loader). */
function copyKatex(to: string): void {
    const from = path.join(ROOT, "node_modules/katex/dist");
    fs.mkdirSync(path.join(to, "fonts"), { recursive: true });
    fs.copyFileSync(path.join(from, "katex.min.css"), path.join(to, "katex.min.css"));
    for (const font of fs.readdirSync(path.join(from, "fonts"))) {
        if (font.endsWith(".woff2")) {
            fs.copyFileSync(path.join(from, "fonts", font), path.join(to, "fonts", font));
        }
    }
}

// The CLI's viewer.
fs.rmSync(path.join(ROOT, "app/out"), { recursive: true, force: true });
const cli = path.join(
    ROOT,
    "node_modules/.bin",
    process.platform === "win32" ? "fullstacked.cmd" : "fullstacked"
);
execFileSync(cli, ["--build", "app"], {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
});
copyKatex(path.join(ROOT, "app/out/katex"));

// The viewer of built sites.
const web = path.join(ROOT, "app/web");
fs.rmSync(web, { recursive: true, force: true });
await esbuild.build({
    entryPoints: { docs: path.join(ROOT, "app/web.tsx") },
    outdir: web,
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "warning",
});
copyKatex(path.join(web, "katex"));

// Node.js: the renderer's entry points and `docs build`.
fs.rmSync(path.join(ROOT, "dist"), { recursive: true, force: true });
await esbuild.build({
    entryPoints: {
        index: path.join(ROOT, "src/index.ts"),
        highlight: path.join(ROOT, "src/highlight/highlight.ts"),
    },
    outdir: path.join(ROOT, "dist"),
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    jsx: "automatic",
    external: [...deps, "react/*"],
    logLevel: "warning",
});
// React (a dev dependency) is bundled in: building a site needs no React install.
await esbuild.build({
    entryPoints: { "build-site": path.join(ROOT, "site/build.ts") },
    outdir: path.join(ROOT, "dist"),
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    external: deps.filter((d) => d !== "react"),
    banner: {
        js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
    },
    logLevel: "warning",
});

const size = (dir: string): string => {
    let bytes = 0;
    for (const f of fs.readdirSync(dir, { recursive: true }) as string[]) {
        const s = fs.statSync(path.join(dir, f));
        if (s.isFile()) bytes += s.size;
    }
    return `${(bytes / 1e6).toFixed(1)} MB`;
};
console.log(
    `app/out ${size(path.join(ROOT, "app/out"))}, app/web ${size(web)}, dist ${size(path.join(ROOT, "dist"))}`
);
