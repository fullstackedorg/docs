import { describe, it } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import katex from "katex";
import { partitionMarkdown } from "../src/markdown/blocks.ts";
import {
    classifyLink,
    createSlugger,
    resolveRepoRelativePath,
    slugify,
} from "../src/markdown/links.ts";
import {
    escapeTextUnderscores,
    findInlineDollar,
    hasMath,
    type KatexLike,
} from "../src/markdown/math.ts";
import { renderMarkdownHtml } from "../src/markdown/render.ts";

const K = katex as unknown as KatexLike;

describe("markdown links", () => {
    it("resolves repository-relative paths against the document folder", () => {
        const cur = "docs/2-components/console.md";
        assert.deepEqual(resolveRepoRelativePath(cur, "./install.md"), {
            path: "docs/2-components/install.md",
            anchor: "",
        });
        assert.deepEqual(resolveRepoRelativePath(cur, "../1-architecture/rbac.md#4-grants"), {
            path: "docs/1-architecture/rbac.md",
            anchor: "4-grants",
        });
        assert.deepEqual(resolveRepoRelativePath(cur, "/src/git/dev-state.ts#L87-L114"), {
            path: "src/git/dev-state.ts",
            anchor: "L87-L114",
        });
        assert.deepEqual(resolveRepoRelativePath(cur, "my%20file.md?raw=1"), {
            path: "docs/2-components/my file.md",
            anchor: "",
        });
        assert.deepEqual(resolveRepoRelativePath("README.md", "#top"), {
            path: "README.md",
            anchor: "top",
        });
        assert.equal(resolveRepoRelativePath("README.md", "../outside.md"), null);
        assert.equal(resolveRepoRelativePath("README.md", "https://x.dev"), null);
    });

    it("classifies anchors, files, submodules and external links", () => {
        const subs = [
            { path: "submodules/tunnels", browseUrl: "https://github.com/o/t/tree/abc" },
            { path: "packages/shared", browseUrl: "/projects/9a1b" },
        ];
        const at = (href: string) => classifyLink(href, "docs/index.md", subs);
        assert.deepEqual(at("#intro"), { kind: "anchor", anchor: "intro" });
        assert.deepEqual(at("./a.md#x"), { kind: "file", path: "docs/a.md", anchor: "x" });
        assert.deepEqual(at("../submodules/tunnels"), {
            kind: "submodule",
            path: "submodules/tunnels",
            browseUrl: "https://github.com/o/t/tree/abc",
        });
        assert.equal(at("/packages/shared/README.md").kind, "submodule");
        assert.deepEqual(at("https://x.dev/a"), { kind: "external", href: "https://x.dev/a" });
        assert.deepEqual(at("mailto:a@b.c"), { kind: "external", href: "mailto:a@b.c" });
        assert.deepEqual(at("//cdn.dev/x"), { kind: "external", href: "https://cdn.dev/x" });
        assert.deepEqual(at("javascript:alert(1)"), { kind: "none" });
        assert.deepEqual(at(""), { kind: "none" });
        assert.deepEqual(at("../../escape.md"), { kind: "none" });
    });

    it("slugs headings like GitHub, unique per document", () => {
        assert.equal(
            slugify(
                "C. Git Submodules Support & External/Internal Repository Links (console/src/projects/files.tsx & src/git/submodules.ts)"
            ),
            "c-git-submodules-support--externalinternal-repository-links-consolesrcprojectsfilestsx--srcgitsubmodulests"
        );
        assert.equal(slugify("Héllo, Wörld!"), "héllo-wörld");
        const slug = createSlugger();
        assert.deepEqual(
            [slug("Intro"), slug("Intro"), slug("Intro"), slug("!!")],
            ["intro", "intro-1", "intro-2", "section"]
        );
    });
});

describe("markdown math", () => {
    it("finds Pandoc-style inline $...$ and never treats prices as math", () => {
        assert.deepEqual(findInlineDollar("so $x^2$ here", 0), { start: 3, end: 8, tex: "x^2" });
        assert.equal(findInlineDollar("costs $100 and $200 total", 0), null);
        assert.equal(findInlineDollar("costs $5.", 0), null);
        assert.equal(findInlineDollar("a $ b $ c", 0), null);
        assert.equal(findInlineDollar("price $5$ flat", 0), null);
        assert.equal(findInlineDollar("escaped \\$x$ no", 0), null);
        assert.equal(findInlineDollar("$a$1", 0), null);
        assert.equal(findInlineDollar("$a\n\nb$", 0), null);
    });

    it("detects documents needing KaTeX", () => {
        assert.ok(hasMath("$$E=mc^2$$"));
        assert.ok(hasMath("inline \\(a+b\\)"));
        assert.ok(hasMath("block \\[x\\]"));
        assert.ok(hasMath("```math\nx\n```"));
        assert.ok(hasMath("so $x$"));
        assert.ok(!hasMath("costs $100 and $200"));
        assert.ok(!hasMath("no math here"));
    });

    it("escapes underscores inside \\text{} for the KaTeX retry", () => {
        assert.equal(escapeTextUnderscores("\\text{a_b} + x_1"), "\\text{a\\_b} + x_1");
        assert.equal(escapeTextUnderscores("\\text{a\\_b}"), "\\text{a\\_b}");
    });

    it("renders block, fenced and inline formulas with KaTeX", () => {
        const html = renderMarkdownHtml(
            "Price $100, $x^2$ and \\(a\\).\n\n$$\n\\frac{1}{2}\n$$\n\n```math\n\\text{snake_case}\n```\n",
            { currentPath: "README.md", katex: K }
        );
        assert.match(html, /Price \$100, <span class="katex-inline" title="x\^2">/);
        assert.match(html, /<span class="katex-inline" title="a">/);
        assert.equal((html.match(/class="katex-display-block"/g) ?? []).length, 2);
        assert.match(html, /data-tex="\\frac\{1\}\{2\}"/);
        assert.doesNotMatch(html, /katex-error/);
    });
});

describe("markdown rendering", () => {
    it("renders GFM with heading ids, alerts, highlighted code and repository images", () => {
        const html = renderMarkdownHtml(
            [
                "# Hello & World",
                "> [!WARNING]",
                "> Careful",
                "",
                "```ts",
                'const a = "x";',
                "```",
                "",
                "![logo](../assets/logo.png) ![ext](https://x.dev/a.png)",
                "",
                "- [x] done",
            ].join("\n"),
            { currentPath: "docs/guide.md" }
        );
        assert.match(html, /<h1 id="hello--world">Hello &amp; World<\/h1>/);
        assert.match(html, /markdown-alert-warning"><p class="markdown-alert-title">Warning<\/p>/);
        assert.match(html, /<span class="tok-keyword">const<\/span>/);
        assert.match(html, /data-code="const a = &quot;x&quot;;"/);
        assert.match(html, /<img data-repo-src="assets\/logo.png" alt="logo">/);
        assert.match(html, /<img src="https:\/\/x.dev\/a.png"/);
        assert.match(html, /type="checkbox"/);
        // Without KaTeX loaded, math stays as text.
        assert.match(renderMarkdownHtml("$x$", { currentPath: "a.md" }), /\$x\$/);
    });

    it("partitions prose, Mermaid diagrams and UI snippets, respecting outer fences", () => {
        const doc = [
            "Intro",
            "```mermaid",
            "graph TD; A-->B",
            "```",
            "````md",
            "```mermaid",
            "not a diagram",
            "```",
            "````",
            '```html preview title="Card"',
            "<b>hi</b>",
            "```",
            '<ui-preview title="Tag">',
            "<i>x</i>",
            "</ui-preview>",
            "Outro",
        ].join("\n");
        const blocks = partitionMarkdown(doc);
        assert.deepEqual(
            blocks.map((b) => b.type),
            ["markdown", "mermaid", "markdown", "snippet", "snippet", "markdown"]
        );
        assert.deepEqual(blocks[1], { type: "mermaid", code: "graph TD; A-->B" });
        assert.match((blocks[2] as { text: string }).text, /not a diagram/);
        assert.deepEqual(blocks[3], { type: "snippet", raw: "<b>hi</b>", title: "Card" });
        assert.deepEqual(blocks[4], { type: "snippet", raw: "<i>x</i>", title: "Tag" });
    });
});
