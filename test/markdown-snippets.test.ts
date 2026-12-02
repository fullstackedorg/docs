import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
    extractSnippetParts,
    generateSnippetHtml,
    snippetFence,
    snippetHeight,
} from "../src/markdown/snippet.ts";

describe("markdown UI snippets", () => {
    it("recognizes snippet fences and their titles", () => {
        assert.deepEqual(snippetFence("html preview"), { title: "" });
        assert.deepEqual(snippetFence("html:preview Login form"), { title: "Login form" });
        assert.deepEqual(snippetFence('html-preview title="Card"'), { title: "Card" });
        assert.deepEqual(snippetFence("html/css/js"), { title: "" });
        assert.deepEqual(snippetFence("ui-snippet"), { title: "" });
        assert.deepEqual(snippetFence("snippet title='X'"), { title: "X" });
        assert.equal(snippetFence("html"), null);
        assert.equal(snippetFence("uikit"), null);
    });

    it("extracts markup, styles and inline scripts", () => {
        const parts = extractSnippetParts(
            '<style>b{color:red}</style>\n<b id="x">hi</b>\n<script src="https://cdn/x.js"></script>\n<script>x.onclick = () => 1;</script>'
        );
        assert.equal(parts.css, "b{color:red}");
        assert.equal(parts.js, "x.onclick = () => 1;");
        assert.equal(parts.html, '<b id="x">hi</b>\n<script src="https://cdn/x.js"></script>');
    });

    it("generates an isolated document reporting size and errors", () => {
        const doc = generateSnippetHtml({
            html: "<p>hi</p>",
            css: "p{}</style><script>bad()</script>",
            js: "var s = '</script>';",
            theme: "light",
            id: "snip-1",
        });
        assert.match(doc, /Content-Security-Policy" content="default-src 'none'/);
        assert.match(doc, /ui-snippet-resize/);
        assert.match(doc, /ui-snippet-error/);
        assert.match(doc, /var id = "snip-1"/);
        assert.match(doc, /background: #ffffff/);
        assert.ok(!doc.includes("p{}</style><script>"), "author CSS cannot close its <style>");
        assert.ok(doc.includes("'<\\/script>'"), "author JS cannot close its <script>");
        assert.equal(snippetHeight(120.4), 121);
        assert.equal(snippetHeight("x"), null);
        assert.equal(snippetHeight(99999), 4000);
    });
});

describe("markdown UI snippet fullscreen", () => {
    const source = (path: string) =>
        fs.readFileSync(new URL(`../src/${path}`, import.meta.url), "utf-8");
    const block = source("react/ui-snippet-block.tsx");
    const modal = source("react/diagram-modal.tsx");
    const css = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf-8");

    /** Runs the reporting script of a snippet document against a stub window. */
    function frame(doc: string) {
        const script = /<script>\n([\s\S]*?)<\/script>/.exec(doc)?.[1] ?? "";
        const listeners: Record<string, (e: unknown) => void> = {};
        const sent: Array<Record<string, unknown>> = [];
        vm.runInNewContext(script, {
            window: {
                addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f),
            },
            document: { addEventListener: () => {} },
            parent: { postMessage: (m: Record<string, unknown>) => sent.push({ ...m }) },
        });
        return { listeners, sent };
    }

    it("forwards an Escape the snippet does not handle so fullscreen can close", () => {
        const doc = generateSnippetHtml({ html: "", css: "", js: "", theme: "dark", id: "s-2" });
        const { listeners, sent } = frame(doc);
        listeners.keydown!({ key: "Enter", defaultPrevented: false });
        listeners.keydown!({ key: "Escape", defaultPrevented: true });
        assert.deepEqual(sent, []);
        listeners.keydown!({ key: "Escape", defaultPrevented: false });
        assert.deepEqual(sent, [{ type: "ui-snippet-escape", id: "s-2" }]);
    });

    it("expands every snippet with the Mermaid viewer's control, styling and keyboard behavior", () => {
        // One component renders every fence and tag alias.
        assert.match(source("react/markdown-preview.tsx"), /<UISnippetBlock\b/);
        assert.match(
            block,
            /label="Expand to fullscreen"\s+onClick=\{\(\) => setExpanded\(true\)\}/
        );
        assert.match(
            block,
            /label="Close preview"\s+onClick=\{\(\) => setExpanded\(false\)\}\s+autoFocus/
        );
        assert.match(block, /data-autofocus=\{props\.autoFocus \|\| undefined\}/);
        assert.match(modal, /aria-label="Close diagram"\s+data-autofocus/);
        assert.match(block, /useFullscreenDialog\(box, expanded,/);
        assert.match(modal, /useFullscreenDialog\(dialog, true, props\.onClose\)/);
        assert.match(block, /data\.type === "ui-snippet-escape"\) setExpanded\(false\)/);
        assert.match(block, /"ui-snippet-box diagram-modal"/);
        assert.match(block, /"ui-snippet-bar diagram-modal-bar"/);
        assert.match(
            css,
            /\.ui-snippet-box\.diagram-modal \.ui-snippet-stage iframe \{\s*min-height: 100%/
        );
    });

    it("keeps the header to one compact row: labelled icon buttons, canvas tools only with a preview", () => {
        const header = block.slice(
            block.indexOf("ui-snippet-bar diagram-modal-bar"),
            block.indexOf("{error ? (")
        );
        assert.match(block, /className="ui-snippet-title" title=/);
        // Icon-only controls carry their label as tooltip and accessible name.
        assert.match(block, /aria-label=\{props\.label\}[\s\S]{0,60}title=\{props\.label\}/);
        assert.match(block, /aria-label=\{o\.icon \? o\.label : undefined\}/);
        for (const label of [
            "Full width",
            "Tablet (768px)",
            "Phone (375px)",
            "Reload preview",
            "Copy source",
        ])
            assert.ok(block.includes(`"${label}"`), label);
        // Width, theme and reload only act on the rendered frame: hidden in Code view.
        assert.match(
            block,
            /\{mode !== "code" \? \(\s*<div className="ui-snippet-group">\s*<Toggle\s+label="Viewport width"/
        );
        assert.doesNotMatch(
            header,
            />\s*(Dark|Light|Reload|Expand|Copy)\s*</,
            "no text labels on tool buttons"
        );
        assert.match(css, /\.ui-snippet-title \{[^}]*text-overflow: ellipsis/);
    });

    it("keeps the running sandboxed frame when toggling fullscreen", () => {
        // A single iframe, never re-parented into a portal: expanding neither reloads the
        // snippet nor loosens its sandbox.
        assert.equal(block.match(/<iframe\n/g)?.length, 1);
        assert.match(block, /sandbox="allow-scripts allow-modals"/);
        assert.doesNotMatch(block, /allow-same-origin|createPortal/);
        assert.match(block, /key=\{reloads\}/);
    });
});
