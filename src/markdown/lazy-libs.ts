/**
 * @fullstacked/docs - Lazily loaded rendering libraries. Mermaid and KaTeX are dynamic imports
 * (their own chunks with a code-splitting bundler), so documents without diagrams or formulas
 * never download them.
 */

import type { Mermaid } from "mermaid";
import type { KatexLike } from "./math.ts";

export interface RendererConfig {
    /**
     * URL of the KaTeX stylesheet (`katex/dist/katex.min.css` and its fonts), linked the first
     * time a formula renders. `null` (the default) when the page already includes it.
     */
    katexStylesheet: string | null;
    /** Mermaid theme of every diagram (`dark` by default). */
    mermaidTheme: "dark" | "default" | "neutral" | "forest" | "base";
}

const config: RendererConfig = { katexStylesheet: null, mermaidTheme: "dark" };

/** Sets renderer options; call it before the first document renders. */
export function configureRenderer(options: Partial<RendererConfig>): void {
    Object.assign(config, options);
}

function ensureStylesheet(href: string): void {
    if (document.querySelector(`link[data-lazy-css="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.lazyCss = href;
    document.head.appendChild(link);
}

let katex: Promise<KatexLike> | null = null;
let katexLoaded: KatexLike | null = null;

/** KaTeX once `loadKatex` resolved, else null (a preview renders formulas on its first render). */
export function loadedKatex(): KatexLike | null {
    return katexLoaded;
}

export function loadKatex(): Promise<KatexLike> {
    katex ??= import("katex").then((m) => {
        if (config.katexStylesheet) ensureStylesheet(config.katexStylesheet);
        return (katexLoaded = m.default as KatexLike);
    });
    katex.catch(() => (katex = null));
    return katex;
}

let mermaid: Promise<Mermaid> | null = null;

function loadMermaid(): Promise<Mermaid> {
    mermaid ??= import("mermaid").then((m) => {
        m.default.initialize({
            startOnLoad: false,
            theme: config.mermaidTheme,
            securityLevel: "strict",
            fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        });
        return m.default;
    });
    mermaid.catch(() => (mermaid = null));
    return mermaid;
}

let queue: Promise<unknown> = Promise.resolve();
let seq = 0;

/** Renders one diagram to SVG; renders run one at a time (Mermaid keeps global state). */
export function renderMermaid(code: string): Promise<string> {
    const job = queue.then(async () => {
        const m = await loadMermaid();
        await m.parse(code);
        const { svg } = await m.render(`fs-docs-mermaid-${++seq}`, code);
        return svg;
    });
    queue = job.catch(() => undefined);
    return job;
}
