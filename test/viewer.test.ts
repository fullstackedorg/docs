import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { comparePaths, defaultDocument, isMarkdown } from "../app/docs.ts";

const doc = (path: string) => ({ path, version: "1:1" });

describe("docs viewer", () => {
    it("lists index documents, then folders, then names case-insensitively and numerically", () => {
        const paths = [
            "b.md",
            "A.md",
            "guide/z.md",
            "guide/2-b.md",
            "guide/10-a.md",
            "a/x.md",
            "README.md",
            "guide/index.md",
        ];
        assert.deepEqual(paths.sort(comparePaths), [
            "README.md",
            "a/x.md",
            "guide/index.md",
            "guide/2-b.md",
            "guide/10-a.md",
            "guide/z.md",
            "A.md",
            "b.md",
        ]);
    });

    it("opens the top README, else the top index, else the first document", () => {
        assert.equal(defaultDocument([doc("a.md"), doc("Readme.md")]), "Readme.md");
        assert.equal(defaultDocument([doc("guide/README.md"), doc("index.md")]), "index.md");
        assert.equal(defaultDocument([doc("guide/a.md")]), "guide/a.md");
        assert.equal(defaultDocument([]), null);
    });

    it("recognizes Markdown files", () => {
        assert.ok(isMarkdown("a/B.MD") && isMarkdown("x.markdown"));
        assert.ok(!isMarkdown("md") && !isMarkdown("a.mdx"));
    });
});

describe("docs CLI", () => {
    const bin = path.resolve(import.meta.dirname, "../bin/docs.js");

    it("prints its usage and version", () => {
        const help = execFileSync("node", [bin, "--help"], { encoding: "utf-8" });
        assert.match(help, /docs \[path\]/);
        assert.match(help, /docs build \[path\]/);
        assert.match(execFileSync("node", [bin, "-v"], { encoding: "utf-8" }), /^\d+\.\d+\.\d+/);
    });

    it("refuses a missing path, unknown options and a second path", () => {
        for (const args of [["./no/such/folder"], ["--nope"], [".", "."], ["--port", "x"]]) {
            const r = spawnSync("node", [bin, ...args], { encoding: "utf-8" });
            assert.equal(r.status, 1, args.join(" "));
            assert.match(r.stderr, /^docs: /);
        }
    });
});
