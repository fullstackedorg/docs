import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSiteMap, fileOf, type SiteData } from "../app/site.ts";
import { jekyllConfig, webUrlOfRemote } from "../site/repo.ts";

const site = (over: Partial<SiteData> = {}): SiteData => ({
    title: "Docs",
    description: "",
    base: "/",
    url: "https://docs.example.org/",
    repo: { blob: "https://github.com/o/r/blob/main/", prefix: "docs/" },
    pages: [
        "index.md",
        "cli.md",
        "api/index.md",
        "api/bundle.md",
        "node/README.md",
        "both/index.md",
        "both/README.md",
    ].map((p) => ({ path: p, title: p })),
    ...over,
});

describe("site URLs", () => {
    const map = createSiteMap(site());

    it("serves documents at clean URLs, folder documents at their folder", () => {
        assert.equal(map.urlOf("index.md"), "");
        assert.equal(map.urlOf("cli.md"), "cli");
        assert.equal(map.urlOf("api/index.md"), "api/");
        assert.equal(map.urlOf("api/bundle.md"), "api/bundle");
        assert.equal(map.urlOf("node/README.md"), "node/");
        // index.md wins over README.md in the same folder.
        assert.equal(map.urlOf("both/index.md"), "both/");
        assert.equal(map.urlOf("both/README.md"), "both/README");
    });

    it("writes each URL to the file static hosts serve it from", () => {
        assert.equal(fileOf(""), "index.html");
        assert.equal(fileOf("api/"), "api/index.html");
        assert.equal(fileOf("api/bundle"), "api/bundle.html");
    });

    it("finds the document of a location, Jekyll's .html URLs included", () => {
        assert.equal(map.pathOf("/"), "index.md");
        assert.equal(map.pathOf("/index.html"), "index.md");
        assert.equal(map.pathOf("/api/bundle"), "api/bundle.md");
        assert.equal(map.pathOf("/api/bundle.html"), "api/bundle.md");
        assert.equal(map.pathOf("/api"), "api/index.md");
        assert.equal(map.pathOf("/api/"), "api/index.md");
        assert.equal(map.pathOf("/node/index.html"), "node/README.md");
        assert.equal(map.pathOf("/nope"), null);
        const sub = createSiteMap(site({ base: "/r/" }));
        assert.equal(sub.pathOf("/r/cli"), "cli.md");
    });

    it("rewrites links: pages, files of the folder, the rest of the repository", () => {
        assert.equal(map.linkHref("cli.md#running", "index.md"), "/cli#running");
        assert.equal(map.linkHref("../cli.md", "api/bundle.md"), "/cli");
        assert.equal(map.linkHref("bundle.md", "api/index.md"), "/api/bundle");
        assert.equal(map.linkHref("./", "api/bundle.md"), "/api/");
        assert.equal(map.linkHref("../node", "api/bundle.md"), "/node/");
        assert.equal(map.linkHref("img/a b.png", "index.md"), "/img/a%20b.png");
        assert.equal(
            map.linkHref("../src/index.ts", "index.md"),
            "https://github.com/o/r/blob/main/src/index.ts"
        );
        assert.equal(map.linkHref("https://x.org/a.md", "index.md"), null);
        assert.equal(map.linkHref("#top", "index.md"), null);
        const noRepo = createSiteMap(site({ repo: null }));
        assert.equal(noRepo.linkHref("cli.md", "index.md"), "/cli");
        assert.equal(noRepo.linkHref("../src/index.ts", "index.md"), null);
    });

    it("links each document to its editor", () => {
        assert.equal(
            map.editUrl("api/bundle.md"),
            "https://github.com/o/r/edit/main/docs/api/bundle.md"
        );
        assert.equal(createSiteMap(site({ repo: null })).editUrl("cli.md"), null);
    });
});

describe("site repository", () => {
    it("turns remotes into web URLs", () => {
        assert.equal(webUrlOfRemote("git@github.com:o/r.git"), "https://github.com/o/r");
        assert.equal(webUrlOfRemote("https://github.com/o/r.git"), "https://github.com/o/r");
        assert.equal(webUrlOfRemote("ssh://git@github.com/o/r"), "https://github.com/o/r");
        assert.equal(webUrlOfRemote("/local/path"), null);
    });

    it("reads one-line values of _config.yml", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-config-"));
        try {
            assert.deepEqual(jekyllConfig(dir), {});
            fs.writeFileSync(
                path.join(dir, "_config.yml"),
                'title: "My Docs"\ndescription: Things to know\ntheme: jekyll-theme-primer\n'
            );
            assert.deepEqual(jekyllConfig(dir), {
                title: "My Docs",
                description: "Things to know",
            });
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

const bin = path.resolve(import.meta.dirname, "../bin/docs.js");
const built = fs.existsSync(path.resolve(import.meta.dirname, "../dist/build-site.js"));

describe("docs build", { skip: built ? false : "npm run build first" }, () => {
    it("builds a static site of a folder", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "docs-build-"));
        try {
            const dir = path.join(tmp, "docs");
            const out = path.join(tmp, "_site");
            const files: Record<string, string> = {
                "index.md":
                    "# Home\n\nWelcome to the docs.\n\nSee [the guide](guide/intro.md#setup).\n",
                "guide/intro.md":
                    "# Intro\n\n## Setup\n\nInline $x^2$ math.\n\n![logo](../img/logo.svg)\n",
                "guide/README.md": "# Guide\n",
                "img/logo.svg": "<svg/>",
                CNAME: "docs.example.org\n",
                "_config.yml": "title: Example\n",
                "_includes/head.html": "<script></script>",
            };
            for (const [f, text] of Object.entries(files)) {
                fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
                fs.writeFileSync(path.join(dir, f), text);
            }
            const log = execFileSync(
                "node",
                [bin, "build", dir, "-o", out, "--repo", "https://github.com/o/r/blob/main"],
                { encoding: "utf-8" }
            );
            assert.match(log, /Built 3 pages/);

            const home = fs.readFileSync(path.join(out, "index.html"), "utf-8");
            assert.match(home, /<title>Example<\/title>/);
            assert.match(home, /<link rel="canonical" href="https:\/\/docs\.example\.org\/">/);
            assert.match(home, /href="\/guide\/intro#setup" data-md-href="guide\/intro\.md#setup"/);
            assert.match(home, /<meta name="description" content="Welcome to the docs\.">/);
            assert.match(home, /id="docs-data"/);

            const intro = fs.readFileSync(path.join(out, "guide/intro.html"), "utf-8");
            assert.match(intro, /<title>Intro · Example<\/title>/);
            assert.match(intro, /class="katex"/);
            assert.match(intro, /_docs\/katex\/katex\.min\.css/);
            assert.match(intro, /src="\/img\/logo\.svg"/);
            assert.match(
                intro,
                /https:\/\/github\.com\/o\/r\/edit\/main\/guide\/intro\.md|\/edit\/main\//
            );

            for (const f of [
                "guide/index.html",
                "guide/intro.md",
                "img/logo.svg",
                "CNAME",
                "404.html",
                ".nojekyll",
                "sitemap.xml",
                "_docs/docs.js",
                "_docs/docs.css",
                "_docs/katex/katex.min.css",
            ]) {
                assert.ok(fs.existsSync(path.join(out, f)), f);
            }
            assert.ok(!fs.existsSync(path.join(out, "_includes")));
            assert.ok(!fs.existsSync(path.join(out, "_config.yml")));
            assert.match(
                fs.readFileSync(path.join(out, "sitemap.xml"), "utf-8"),
                /<loc>https:\/\/docs\.example\.org\/guide\/intro<\/loc>/
            );

            // A rebuild replaces its own output; anything else is refused.
            execFileSync("node", [bin, "build", dir, "-o", out], { encoding: "utf-8" });
            fs.mkdirSync(path.join(tmp, "other"));
            fs.writeFileSync(path.join(tmp, "other/keep.txt"), "");
            const r = spawnSync("node", [bin, "build", dir, "-o", path.join(tmp, "other")], {
                encoding: "utf-8",
            });
            assert.equal(r.status, 1);
            assert.match(r.stderr, /^docs build: .*not empty/);
            assert.ok(fs.existsSync(path.join(tmp, "other/keep.txt")));
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
        }
    });
});
