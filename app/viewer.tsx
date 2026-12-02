/**
 * @fullstacked/docs viewer - Browses a folder's Markdown with the shared renderer. With a live
 * source (the `docs` CLI) it rescans every POLL_MS and re-reads the open document when it
 * changed. A built site passes its page's document and the page list as initial data, so the
 * first render is complete without waiting for anything.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { highlight, languageForPath } from "../src/highlight/highlight.ts";
import { MarkdownPreview } from "../src/react/markdown-preview.tsx";
import { Tokens } from "../src/react/tokens.tsx";
import { defaultDocument, isMarkdown, type DocFile, type DocsSource } from "./docs.ts";
import { Layout, NotFound } from "./layout.tsx";
import type { Route, Router } from "./router.ts";

const POLL_MS = 1000;
/** Other files linked from a document are shown as highlighted text up to this size. */
const MAX_TEXT = 1 << 20;

export type Doc =
    | { path: string; version: string | null; text: string }
    | { path: string; version: string | null; error: string };

async function load(source: DocsSource, path: string, version: string | null): Promise<Doc> {
    if (version === null) return { path, version: null, error: "This page does not exist." };
    if (!isMarkdown(path) && Number(version.split(":")[1]) > MAX_TEXT) {
        return { path, version, error: "This file is too large to show." };
    }
    try {
        return { path, version, text: await source.read(path) };
    } catch (e) {
        return { path, version, error: e instanceof Error ? e.message : String(e) };
    }
}

function SourceView(props: { path: string; text: string }) {
    const tokens = useMemo(
        () => highlight(props.text, languageForPath(props.path)),
        [props.path, props.text]
    );
    return (
        <pre className="code-pre docs-source">
            <code>
                <Tokens tokens={tokens} />
            </code>
        </pre>
    );
}

function LiveStatus(props: { updated: Date | null }) {
    return (
        <span className="docs-live small dim" title="Re-renders when files change">
            <span className="docs-live-dot" />
            {props.updated ? `Updated ${props.updated.toLocaleTimeString()}` : "Watching"}
        </span>
    );
}

export function Viewer(props: {
    title: string;
    homeHref: string;
    source: DocsSource;
    router: Router;
    /** The document of an empty route (the CLI's file argument); default: README / index. */
    initial?: string;
    /** An empty route is a missing page (built sites) rather than "open the default". */
    emptyIsMissing?: boolean;
    initialFiles?: DocFile[];
    initialDoc?: Doc;
}) {
    const { source, router } = props;
    const [files, setFiles] = useState<DocFile[] | null>(props.initialFiles ?? null);
    const [route, setRoute] = useState<Route>(() => router.current());
    const [doc, setDoc] = useState<Doc | null>(props.initialDoc ?? null);
    const [updated, setUpdated] = useState<Date | null>(null);
    const [menu, setMenu] = useState(false);
    const images = useRef(new Map<string, Promise<string>>());

    const open = useCallback(
        (path: string, anchor = "") => {
            // A built site has its pages only: other files of the folder are plain URLs.
            if (!source.live && files && !files.some((f) => f.path === path)) {
                location.assign(router.href(path, anchor));
                return;
            }
            router.go(path, anchor);
            setMenu(false);
        },
        [router, source, files]
    );

    useEffect(() => router.listen(() => setRoute(router.current())), [router]);

    // The first document of an empty route: the CLI's file, else README / index / the first.
    useEffect(() => {
        if (route.path || !files || props.emptyIsMissing) return;
        const first = props.initial || defaultDocument(files);
        if (first) router.go(first, "", true);
    }, [route.path, files, props.initial, props.emptyIsMissing, router]);

    // Loads the open document, and with a live source polls the tree and the document.
    const docRef = useRef(doc);
    docRef.current = doc;
    useEffect(() => {
        let live = true;
        let timer: ReturnType<typeof setTimeout>;
        const poll = async (): Promise<void> => {
            const [listed, version] = await Promise.all([
                source.live || !files ? source.list() : Promise.resolve(null),
                route.path ? source.version(route.path) : Promise.resolve(null),
            ]);
            if (!live) return;
            if (listed) setFiles((prev) => (prev && sameFiles(prev, listed) ? prev : listed));
            const current = docRef.current;
            if (route.path && (current?.path !== route.path || current.version !== version)) {
                const next = await load(source, route.path, version);
                if (!live) return;
                if (current?.path === route.path) {
                    for (const url of images.current.values())
                        void url.then(URL.revokeObjectURL, () => undefined);
                    images.current.clear();
                    setUpdated(new Date());
                }
                setDoc(next);
                if (!source.live && current?.path !== route.path) scrollToTop(route.anchor);
            }
        };
        const tick = (): void =>
            void poll()
                .catch(() => undefined)
                .finally(() => {
                    if (live && source.live) timer = setTimeout(tick, POLL_MS);
                });
        tick();
        return () => {
            live = false;
            clearTimeout(timer);
        };
        // `files` is only read for the first list: a built site lists its pages up front.
    }, [route.path, source]);

    const shown = doc?.path === route.path ? doc : null;
    const title = files?.find((f) => f.path === route.path)?.title;
    const home = !route.path || router.href(route.path) === props.homeHref;
    useEffect(() => {
        const name = home ? "" : title || route.path;
        document.title = name && name !== props.title ? `${name} · ${props.title}` : props.title;
    }, [home, title, route.path, props.title]);

    const loadImage = useCallback(
        (path: string): Promise<string> => {
            let url = images.current.get(path);
            if (!url) images.current.set(path, (url = source.loadImage(path)));
            return url;
        },
        [source]
    );

    const missing = !route.path && props.emptyIsMissing;
    return (
        <Layout
            title={props.title}
            homeHref={props.homeHref}
            path={route.path}
            files={files ?? []}
            hrefOf={(p) => router.href(p)}
            onOpen={(p) => open(p)}
            status={source.live ? <LiveStatus updated={updated} /> : null}
            editUrl={route.path ? source.editUrl?.(route.path) : null}
            menu={menu}
            onMenu={() => setMenu(!menu)}
        >
            {missing ? (
                <NotFound />
            ) : !shown ? (
                <p className="small dim">{files && !route.path ? "No Markdown files." : ""}</p>
            ) : "error" in shown ? (
                <div className="markdown-alert markdown-alert-warning">
                    <p className="markdown-alert-title">{shown.path}</p>
                    <p>{shown.error}</p>
                </div>
            ) : isMarkdown(shown.path) ? (
                <MarkdownPreview
                    source={shown.text}
                    currentPath={shown.path}
                    anchor={route.anchor}
                    loadImage={loadImage}
                    onOpenFile={open}
                    linkHref={source.linkHref}
                />
            ) : (
                <SourceView path={shown.path} text={shown.text} />
            )}
        </Layout>
    );
}

/** A new page of a built site starts at its top (or its anchor, scrolled by the preview). */
function scrollToTop(anchor: string): void {
    if (!anchor) document.querySelector(".docs-main")?.scrollTo(0, 0);
}

function sameFiles(a: DocFile[], b: DocFile[]): boolean {
    return a.length === b.length && a.every((f, i) => f.path === b[i]!.path);
}
