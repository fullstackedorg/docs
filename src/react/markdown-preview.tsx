/**
 * @fullstacked/docs - Rendered Markdown: sanitized `marked` prose, Mermaid cards, UI snippets
 * and KaTeX formulas, with repository-aware links (headings, files, submodules, external tabs).
 * Where documents live is the host's business: it loads relative images (`loadImage`) and opens
 * the files and submodules that links point to (`onOpenFile`, `onOpenSubmodule`).
 */

import DOMPurify from "dompurify";
import React, {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent,
} from "react";
import { partitionMarkdown } from "../markdown/blocks.ts";
import { loadedKatex, loadKatex } from "../markdown/lazy-libs.ts";
import { classifyLink, isExternalHref, resolveRepoRelativePath } from "../markdown/links.ts";
import { hasMath, type KatexLike } from "../markdown/math.ts";
import { renderMarkdownHtml } from "../markdown/render.ts";
import { MermaidBlock } from "./mermaid-block.tsx";
import { UISnippetBlock } from "./ui-snippet-block.tsx";

export interface Submodule {
    /** Repository path of the submodule. */
    path: string;
    /** Where to browse it, if known. */
    browseUrl: string | null;
}

export interface MarkdownPreviewProps {
    /** The Markdown source. */
    source: string;
    /** Repository path of the document: relative links and images resolve against its folder. */
    currentPath: string;
    /**
     * URL of a repository image (path resolved from the repository root, no leading `/`).
     * Default: the path itself, relative to the page.
     */
    loadImage?: (path: string) => Promise<string>;
    /** Heading to scroll to (`#anchor` of the URL). */
    anchor?: string;
    /** A link to another repository file. Default: the browser follows it. */
    onOpenFile?: (path: string, anchor: string) => void;
    /**
     * Rewrites link targets for where the documents are published (see `renderMarkdownHtml`):
     * a rewritten external target opens as an external link, an internal one still goes
     * through `onOpenFile`.
     */
    linkHref?: (href: string, currentPath: string) => string | null;
    submodules?: Submodule[];
    /** A link into a submodule. Default: opens its `browseUrl` in a new tab. */
    onOpenSubmodule?: (s: Submodule) => void;
    className?: string;
}

/** Document folder for the sanitizer hook (sanitizing is synchronous). */
let sanitizingPath = "";
let hooked = false;

function sanitize(html: string, currentPath: string): string {
    if (!hooked) {
        hooked = true;
        DOMPurify.addHook("afterSanitizeAttributes", (node) => {
            const el = node as Element;
            if (el.tagName === "IMG") {
                // A raw <img src="./x.png"> is a repository file: loaded through loadImage.
                const src = el.getAttribute("src") ?? "";
                if (src && !isExternalHref(src) && !src.startsWith("data:image/")) {
                    const resolved = resolveRepoRelativePath(sanitizingPath, src);
                    el.removeAttribute("src");
                    if (resolved) el.setAttribute("data-repo-src", resolved.path);
                }
            } else if (el.tagName === "A" && isExternalHref(el.getAttribute("href") ?? "")) {
                el.setAttribute("target", "_blank");
                el.setAttribute("rel", "noopener noreferrer");
            }
        });
    }
    sanitizingPath = currentPath;
    return DOMPurify.sanitize(html, {
        ADD_ATTR: ["target"],
        FORBID_TAGS: ["style", "form", "iframe", "object", "embed"],
    });
}

function Prose(props: {
    text: string;
    currentPath: string;
    katex: KatexLike | null;
    linkHref?: MarkdownPreviewProps["linkHref"];
}) {
    const html = useMemo(
        () =>
            sanitize(
                renderMarkdownHtml(props.text, {
                    currentPath: props.currentPath,
                    katex: props.katex,
                    linkHref: props.linkHref,
                }),
                props.currentPath
            ),
        [props.text, props.currentPath, props.katex, props.linkHref]
    );
    return <div className="md-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

const relativeImage = (path: string): Promise<string> => Promise.resolve(path);

function scrollToAnchor(
    root: HTMLElement | null,
    anchor: string,
    behavior: ScrollBehavior = "smooth"
): void {
    root?.querySelector(`[id="${CSS.escape(anchor)}"]`)?.scrollIntoView({
        behavior,
        block: "start",
    });
}

export function MarkdownPreview(props: MarkdownPreviewProps) {
    const root = useRef<HTMLDivElement>(null);
    const blocks = useMemo(() => partitionMarkdown(props.source), [props.source]);
    const needsMath = useMemo(() => hasMath(props.source), [props.source]);
    const [katex, setKatex] = useState<KatexLike | null>(loadedKatex);
    const loadImage = props.loadImage ?? relativeImage;

    useEffect(() => {
        if (needsMath && !katex) void loadKatex().then(setKatex, () => undefined);
    }, [needsMath, katex]);

    useEffect(() => {
        for (const img of root.current?.querySelectorAll<HTMLImageElement>("img[data-repo-src]") ??
            []) {
            if (img.src) continue;
            loadImage(img.dataset.repoSrc!).then(
                (u) => (img.src = u),
                () => img.classList.add("md-image-missing")
            );
        }
    });

    // Before paint: a page that opens at an anchor is there on its first frame (a smooth scroll
    // from the top only when the anchor changes later).
    const scrolled = useRef(false);
    useLayoutEffect(() => {
        const el = root.current;
        const anchor = props.anchor;
        if (!el || !anchor) return;
        scrollToAnchor(el, anchor, scrolled.current ? "smooth" : "auto");
        scrolled.current = true;
        // Diagrams, formulas and images render after the scroll and push the heading down:
        // follow it until the reader takes over (or a few seconds pass).
        let first = true;
        const observer = new ResizeObserver(() => {
            if (!first) scrollToAnchor(el, anchor, "auto");
            first = false;
        });
        observer.observe(el);
        const events = ["wheel", "touchstart", "keydown", "mousedown"] as const;
        const release = (): void => {
            observer.disconnect();
            clearTimeout(timer);
            for (const t of events) window.removeEventListener(t, release, true);
        };
        const timer = setTimeout(release, 5000);
        for (const t of events)
            window.addEventListener(t, release, { capture: true, passive: true });
        return release;
    }, [props.anchor, blocks, katex]);

    const onClick = (e: MouseEvent<HTMLDivElement>): void => {
        const el = e.target as HTMLElement;
        const copyBtn = el.closest<HTMLElement>(".md-copy-btn, .katex-copy-btn");
        if (copyBtn) {
            const text = copyBtn.dataset.code ?? copyBtn.dataset.tex ?? "";
            void navigator.clipboard?.writeText(text).then(() => {
                copyBtn.textContent = "Copied!";
                setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
            });
            return;
        }
        const a = el.closest<HTMLAnchorElement>("a[href]");
        if (!a || !root.current?.contains(a)) return;
        // Rewritten to another site (linkHref): an ordinary external link.
        if (a.dataset.mdHref && isExternalHref(a.getAttribute("href") ?? "")) return;
        // New tab, new window, download: the browser's.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        const href = a.dataset.mdHref ?? a.getAttribute("href");
        const target = classifyLink(href, props.currentPath, props.submodules);
        if (target.kind === "external") return;
        if (target.kind === "anchor") {
            e.preventDefault();
            scrollToAnchor(root.current, target.anchor);
        } else if (target.kind === "file") {
            if (!props.onOpenFile) return;
            e.preventDefault();
            props.onOpenFile(target.path, target.anchor);
        } else if (target.kind === "submodule") {
            e.preventDefault();
            const sub = props.submodules?.find((s) => s.path === target.path);
            if (sub && props.onOpenSubmodule) props.onOpenSubmodule(sub);
            else if (sub?.browseUrl) window.open(sub.browseUrl, "_blank", "noopener,noreferrer");
        } else e.preventDefault();
    };

    return (
        <div className={`markdown-body ${props.className ?? ""}`} ref={root} onClick={onClick}>
            {blocks.map((b, i) =>
                b.type === "markdown" ? (
                    <Prose
                        key={i}
                        text={b.text}
                        currentPath={props.currentPath}
                        katex={katex}
                        linkHref={props.linkHref}
                    />
                ) : b.type === "mermaid" ? (
                    <MermaidBlock key={i} code={b.code} />
                ) : (
                    <UISnippetBlock key={i} raw={b.raw} title={b.title} />
                )
            )}
        </div>
    );
}
