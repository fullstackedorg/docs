/**
 * @fullstacked/docs - The script of a site built by `docs build`. Each page is pre-rendered
 * (readable and indexable before this runs) and embeds its document and the page list
 * (#docs-data): the viewer takes over with that data, so its first render matches without a
 * request, then navigates between pages in place, fetching their Markdown.
 */

import React from "react";
import { createRoot } from "react-dom/client";
import { hasMath } from "../src/markdown/math.ts";
import { configureRenderer, loadKatex } from "../src/markdown/lazy-libs.ts";
import type { DocFile, DocsSource } from "./docs.ts";
import { pathRouter } from "./router.ts";
import { createSiteMap, type PageData } from "./site.ts";
import { Viewer } from "./viewer.tsx";
import "../src/theme.css";
import "../src/styles.css";
import "./app.css";

const data = JSON.parse(document.getElementById("docs-data")!.textContent!) as PageData;
const { site } = data;
const map = createSiteMap(site);
const assets = `${site.base}_docs/`;

const files: DocFile[] = site.pages.map((p) => ({ path: p.path, version: "", title: p.title }));
const pages = new Set(files.map((f) => f.path));

const source: DocsSource = {
    live: false,
    list: async () => files,
    version: async (path) => (pages.has(path) ? "" : null),
    async read(path) {
        // The Markdown is published next to each page (guide/intro.md).
        const res = await fetch(site.base + path.split("/").map(encodeURIComponent).join("/"));
        if (!res.ok) throw new Error(`${path}: ${res.status} ${res.statusText}`);
        return res.text();
    },
    loadImage: async (path) => site.base + path.split("/").map(encodeURIComponent).join("/"),
    linkHref: map.linkHref,
    editUrl: map.editUrl,
};

configureRenderer({ katexStylesheet: `${assets}katex/katex.min.css` });

// Formulas are on the pre-rendered page already: render them on the first render too.
if (data.source && hasMath(data.source)) await loadKatex().catch(() => undefined);

const root = document.getElementById("root")!;
createRoot(root).render(
    <Viewer
        title={site.title}
        homeHref={site.base}
        source={source}
        router={pathRouter(map, site.base)}
        emptyIsMissing
        initialFiles={files}
        initialDoc={
            data.path && data.source !== null
                ? { path: data.path, version: "", text: data.source }
                : undefined
        }
    />
);
