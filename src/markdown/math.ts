/**
 * @fullstacked/docs - LaTeX / KaTeX math in Markdown.
 *
 * Display math: `$$...$$`, `\[...\]` and ```math / latex / katex fences, rendered as a Formula
 * card with a Copy button. Inline math: `\(...\)` and Pandoc-style `$...$` (the opening `$`
 * is followed by a non-space, the closing one preceded by a non-space and not followed by a
 * digit, and plain amounts never count), so prose prices such as `$100` stay text. KaTeX is
 * passed in (it is loaded lazily by the view).
 */

import type { MarkedExtension, Tokens } from "marked";
import { escapeHtml } from "../highlight/highlight.ts";

export interface KatexLike {
    renderToString(
        tex: string,
        opts: { displayMode: boolean; throwOnError: boolean; output?: "html" | "htmlAndMathml" }
    ): string;
}

export const MATH_FENCES = new Set(["math", "latex", "katex", "tex"]);

/** Cheap check deciding whether KaTeX must be loaded for a document. */
export function hasMath(src: string): boolean {
    return (
        /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)/.test(src) ||
        /^[ \t]*(?:`{3,}|~{3,})[ \t]*(?:math|latex|katex|tex)\b/m.test(src) ||
        findInlineDollar(src, 0) !== null
    );
}

/** `\text{snake_case}` fails in KaTeX unless `_` is escaped. */
export function escapeTextUnderscores(tex: string): string {
    return tex.replace(
        /\\text\{([^{}]*)\}/g,
        (_, body: string) => `\\text{${body.replace(/(?<!\\)_/g, "\\_")}}`
    );
}

function render(katex: KatexLike, tex: string, displayMode: boolean): string {
    try {
        return katex.renderToString(tex, { displayMode, throwOnError: true });
    } catch {
        try {
            return katex.renderToString(escapeTextUnderscores(tex), {
                displayMode,
                throwOnError: true,
            });
        } catch {
            return katex.renderToString(tex, { displayMode, throwOnError: false });
        }
    }
}

export function renderDisplayMathCard(tex: string, katex: KatexLike): string {
    const source = escapeHtml(tex.trim());
    return (
        `<div class="katex-display-block"><div class="katex-display-head">` +
        `<span class="katex-display-label">Formula</span>` +
        `<button type="button" class="btn btn-ghost btn-sm katex-copy-btn" data-tex="${source}">Copy</button>` +
        `</div><div class="katex-display-body">${render(katex, tex.trim(), true)}</div></div>`
    );
}

/** Inline formula (`display` for `$$...$$` inside a paragraph: display style, inline box). */
export function renderInlineMath(tex: string, katex: KatexLike, display = false): string {
    const source = escapeHtml(tex.trim());
    return `<span class="katex-inline" title="${source}">${render(katex, tex.trim(), display)}</span>`;
}

/** The first inline `$...$` span at or after `from`, honoring the Pandoc and currency rules. */
export function findInlineDollar(
    src: string,
    from: number
): { start: number; end: number; tex: string } | null {
    for (let i = src.indexOf("$", from); i >= 0; i = src.indexOf("$", i + 1)) {
        if (src[i - 1] === "\\" || src[i + 1] === "$" || src[i - 1] === "$") continue;
        const open = src[i + 1];
        if (!open || /\s/.test(open)) continue;
        for (let j = src.indexOf("$", i + 1); j >= 0; j = src.indexOf("$", j + 1)) {
            if (src[j - 1] === "\\") continue;
            if (src.slice(i + 1, j).includes("\n\n")) break;
            if (/\s/.test(src[j - 1]!) || /\d/.test(src[j + 1] ?? "")) break;
            const tex = src.slice(i + 1, j);
            if (/^[\d.,\s]+$/.test(tex)) break;
            return { start: i, end: j + 1, tex };
        }
    }
    return null;
}

interface MathToken extends Tokens.Generic {
    type: "mathBlock" | "mathInline";
    raw: string;
    text: string;
    display?: boolean;
}

const BLOCK = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n+|$)/;
const INLINE_PAREN = /^\\\(([\s\S]+?)\\\)/;
const INLINE_DISPLAY = /^\$\$([^$\n][\s\S]*?)\$\$/;

/** Marked extension rendering math with `katex` (block and inline). */
export function createMathExtension(katex: KatexLike): MarkedExtension {
    return {
        extensions: [
            {
                name: "mathBlock",
                level: "block",
                start: (src: string) => src.match(/^ {0,3}(?:\$\$|\\\[)/m)?.index,
                tokenizer(src: string): MathToken | undefined {
                    const m = BLOCK.exec(src);
                    if (!m) return undefined;
                    return { type: "mathBlock", raw: m[0], text: m[1] ?? m[2] ?? "" };
                },
                renderer: (t) => renderDisplayMathCard((t as MathToken).text, katex),
            },
            {
                name: "mathInline",
                level: "inline",
                start(src: string) {
                    const paren = src.search(/(?<!\\)\\\(/);
                    const dollar = findInlineDollar(src, 0)?.start ?? -1;
                    const display = src.indexOf("$$");
                    const all = [paren, dollar, display].filter((n) => n >= 0);
                    return all.length ? Math.min(...all) : undefined;
                },
                tokenizer(src: string): MathToken | undefined {
                    const paren = INLINE_PAREN.exec(src);
                    if (paren) return { type: "mathInline", raw: paren[0], text: paren[1]! };
                    const display = INLINE_DISPLAY.exec(src);
                    if (display) {
                        return {
                            type: "mathInline",
                            raw: display[0],
                            text: display[1]!,
                            display: true,
                        };
                    }
                    const span = findInlineDollar(src, 0);
                    if (!span || span.start !== 0) return undefined;
                    return { type: "mathInline", raw: src.slice(0, span.end), text: span.tex };
                },
                renderer(t) {
                    const m = t as MathToken;
                    return renderInlineMath(m.text, katex, m.display);
                },
            },
        ],
    };
}
