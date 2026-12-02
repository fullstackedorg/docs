/**
 * @fullstacked/docs build - One page of a built site: the document pre-rendered with the shared
 * renderer (KaTeX included; Mermaid diagrams and UI snippets show their source until the
 * page's script renders them), inside the viewer's layout rendered to static HTML, with its
 * metadata and the data the script takes over with.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { escapeHtml } from "../src/highlight/highlight.ts";
import { partitionMarkdown } from "../src/markdown/blocks.ts";
import { plainText } from "../src/markdown/links.ts";
import { hasMath, type KatexLike } from "../src/markdown/math.ts";
import { renderMarkdownHtml } from "../src/markdown/render.ts";
import { extractSnippetParts } from "../src/markdown/snippet.ts";
import type { DocFile } from "../app/docs.ts";
import { Layout, NotFound } from "../app/layout.tsx";
import type { PageData, SiteData, SiteMap } from "../app/site.ts";

/** Pre-rendered body of a document (the content of `.markdown-body`). */
export function renderDocument(
    source: string,
    path: string,
    ctx: { katex: KatexLike; map: SiteMap; base: string }
): string {
    const linkHref = (href: string, current: string) => ctx.map.linkHref(href, current);
    return partitionMarkdown(source)
        .map((b) => {
            if (b.type === "markdown") {
                const html = renderMarkdownHtml(b.text, {
                    currentPath: path,
                    katex: ctx.katex,
                    linkHref,
                }).replace(
                    / data-repo-src="([^"]*)"/g,
                    (_, p: string) => ` src="${ctx.base}${p}" loading="lazy"`
                );
                return `<div class="md-prose">${html}</div>`;
            }
            if (b.type === "mermaid") {
                return (
                    `<div class="mermaid-box"><div class="mermaid-head"><span class="small muted">Mermaid diagram</span></div>` +
                    `<pre class="code-pre mermaid-source">${escapeHtml(b.code)}</pre></div>`
                );
            }
            const title = b.title || "UI snippet";
            const parts = extractSnippetParts(b.raw);
            return (
                `<div class="ui-snippet-box"><div class="ui-snippet-bar"><span class="ui-snippet-title">${escapeHtml(title)}</span></div>` +
                `<pre class="code-pre">${escapeHtml(parts.html || b.raw)}</pre></div>`
            );
        })
        .join("\n");
}

/** First heading (title) and first paragraph (description) of a pre-rendered document. */
export function summarize(html: string): { title: string | null; description: string } {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const p = /<p>([\s\S]*?)<\/p>/.exec(html);
    const text = p ? plainText(p[1]!).replace(/\s+/g, " ").trim() : "";
    const description =
        text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}...` : text;
    return { title: h1 ? plainText(h1[1]!).trim() : null, description };
}

const json = (value: unknown): string =>
    JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");

export function pageHtml(opts: {
    site: SiteData;
    map: SiteMap;
    files: DocFile[];
    /** null: the 404 page. */
    page: { path: string; source: string; html: string; title: string; description: string } | null;
}): string {
    const { site, map, page } = opts;
    const assets = `${site.base}_docs/`;
    // The home page is the site: its title alone.
    const home = !page || map.urlOf(page.path) === "";
    const title = home || page.title === site.title ? site.title : `${page.title} · ${site.title}`;
    const description = page?.description || site.description;
    const canonical = page && site.url ? site.url + map.urlOf(page.path) : null;
    const encode = (p: string) => p.split("/").map(encodeURIComponent).join("/");
    const body = renderToStaticMarkup(
        createElement(Layout, {
            title: site.title,
            homeHref: site.base,
            path: page?.path ?? "",
            files: opts.files,
            hrefOf: (p: string) => site.base + encode(map.urlOf(p)),
            editUrl: page ? map.editUrl(page.path) : null,
            children: page
                ? createElement("div", {
                      className: "markdown-body",
                      dangerouslySetInnerHTML: { __html: page.html },
                  })
                : createElement(NotFound),
        })
    );
    const data: PageData = { site, path: page?.path ?? null, source: page?.source ?? null };
    const math = page && hasMath(page.source);
    const meta = [
        `<title>${escapeHtml(title)}</title>`,
        description ? `<meta name="description" content="${escapeHtml(description)}">` : "",
        canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : "",
        `<meta property="og:type" content="website">`,
        `<meta property="og:site_name" content="${escapeHtml(site.title)}">`,
        `<meta property="og:title" content="${escapeHtml(home ? site.title : page.title)}">`,
        description ? `<meta property="og:description" content="${escapeHtml(description)}">` : "",
        canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}">` : "",
        page ? "" : `<meta name="robots" content="noindex">`,
    ].filter(Boolean);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
${meta.join("\n")}
<link rel="stylesheet" href="${assets}docs.css">
${math ? `<link rel="stylesheet" href="${assets}katex/katex.min.css" data-lazy-css="${assets}katex/katex.min.css">\n` : ""}<script type="module" src="${assets}docs.js"></script>
</head>
<body>
<div id="root">${body}</div>
<script type="application/json" id="docs-data">${json(data)}</script>
</body>
</html>
`;
}
