/**
 * @fullstacked/docs - Markdown prose to HTML with `marked` (GFM, line breaks, GitHub
 * alerts, heading ids, highlighted code fences with a Copy button, KaTeX math when loaded).
 * Repository images are emitted with `data-repo-src` (resolved against the document's folder)
 * for the view to fetch through the authenticated API. The output is not sanitized here: the
 * view passes it through DOMPurify before inserting it.
 */

import { Marked, type Tokens } from "marked";
import { escapeHtml, highlightHtml, languageForFence } from "../highlight/highlight.ts";
import { createSlugger, isExternalHref, plainText, resolveRepoRelativePath } from "./links.ts";
import { MATH_FENCES, createMathExtension, renderDisplayMathCard, type KatexLike } from "./math.ts";

export interface RenderOptions {
    /** Repository path of the document (relative links and images resolve against its folder). */
    currentPath: string;
    katex?: KatexLike | null;
    /**
     * Rewrites a link target (`./install.md#x`) for where the document is published
     * (`/install#x`); null keeps it. The original stays in `data-md-href`, which the viewer
     * classifies, so a rewritten link still opens inside it.
     */
    linkHref?: (href: string, currentPath: string) => string | null;
}

const ALERTS: Record<string, string> = {
    NOTE: "Note",
    TIP: "Tip",
    IMPORTANT: "Important",
    WARNING: "Warning",
    CAUTION: "Caution",
};

function codeCard(text: string, lang: string): string {
    const label = lang ? `<span class="md-code-lang">${escapeHtml(lang)}</span>` : "<span></span>";
    return (
        `<div class="md-code"><div class="md-code-head">${label}` +
        `<button type="button" class="btn btn-ghost btn-sm md-copy-btn" data-code="${escapeHtml(text)}">Copy</button>` +
        `</div><pre class="code-pre"><code>${highlightHtml(text, languageForFence(lang))}</code></pre></div>`
    );
}

function image(token: Tokens.Image, currentPath: string): string {
    const alt = escapeHtml(token.text ?? "");
    const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
    const href = token.href ?? "";
    if (isExternalHref(href) || href.startsWith("data:image/")) {
        return `<img src="${escapeHtml(href)}" alt="${alt}"${title} loading="lazy">`;
    }
    const resolved = resolveRepoRelativePath(currentPath, href);
    if (!resolved) return `<span class="md-image-missing">${alt}</span>`;
    return `<img data-repo-src="${escapeHtml(resolved.path)}" alt="${alt}"${title}>`;
}

export function renderMarkdownHtml(src: string, opts: RenderOptions): string {
    const slug = createSlugger();
    const md = new Marked({ gfm: true, breaks: true });
    md.use({
        renderer: {
            heading({ tokens, depth }) {
                const inner = this.parser.parseInline(tokens);
                return `<h${depth} id="${escapeHtml(slug(plainText(inner)))}">${inner}</h${depth}>\n`;
            },
            code({ text, lang }) {
                const info = (lang ?? "").trim();
                const word = info.split(/\s/)[0]!.toLowerCase();
                if (MATH_FENCES.has(word) && opts.katex)
                    return renderDisplayMathCard(text, opts.katex);
                return codeCard(text, info.split(/\s/)[0] ?? "");
            },
            blockquote({ tokens, text }) {
                const alert = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(
                    text
                );
                if (!alert) return `<blockquote>\n${this.parser.parse(tokens)}</blockquote>\n`;
                const kind = alert[1]!.toUpperCase();
                const body = md.parse(text.slice(alert[0].length)) as string;
                return (
                    `<div class="markdown-alert markdown-alert-${kind.toLowerCase()}">` +
                    `<p class="markdown-alert-title">${ALERTS[kind]}</p>${body}</div>\n`
                );
            },
            image(token) {
                return image(token, opts.currentPath);
            },
            link({ href, title, tokens }) {
                const inner = this.parser.parseInline(tokens);
                const rewritten = href ? (opts.linkHref?.(href, opts.currentPath) ?? null) : null;
                const t = title ? ` title="${escapeHtml(title)}"` : "";
                if (rewritten === null || rewritten === href)
                    return `<a href="${escapeHtml(href)}"${t}>${inner}</a>`;
                return `<a href="${escapeHtml(rewritten)}" data-md-href="${escapeHtml(href)}"${t}>${inner}</a>`;
            },
        },
    });
    if (opts.katex) md.use(createMathExtension(opts.katex));
    return md.parse(src, { async: false }) as string;
}
