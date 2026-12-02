/**
 * @fullstacked/docs viewer - Where the open document lives in the URL: the hash for the `docs`
 * CLI (`#guide/a.md#anchor`, one page), the path for a built site (`/guide/a#anchor`, one URL
 * per document, navigated with the History API).
 */

import type { SiteMap } from "./site.ts";

export interface Route {
    /** The document, "" when the URL names none. */
    path: string;
    anchor: string;
}

export interface Router {
    current(): Route;
    href(path: string, anchor?: string): string;
    go(path: string, anchor?: string, replace?: boolean): void;
    /** Calls back on every route change, returns the unsubscribe. */
    listen(cb: () => void): () => void;
}

function decode(s: string): string {
    try {
        return decodeURIComponent(s);
    } catch {
        return s;
    }
}

const encodePath = (path: string): string => path.split("/").map(encodeURIComponent).join("/");

export function hashRouter(): Router {
    const href = (path: string, anchor = ""): string =>
        `#${encodePath(path)}${anchor ? `#${encodeURIComponent(anchor)}` : ""}`;
    return {
        current() {
            const hash = location.hash.slice(1);
            const at = hash.indexOf("#");
            return {
                path: decode(at < 0 ? hash : hash.slice(0, at)),
                anchor: decode(at < 0 ? "" : hash.slice(at + 1)),
            };
        },
        href,
        go(path, anchor, replace) {
            if (replace) location.replace(href(path, anchor));
            else location.hash = href(path, anchor);
        },
        listen(cb) {
            window.addEventListener("hashchange", cb);
            return () => window.removeEventListener("hashchange", cb);
        },
    };
}

export function pathRouter(map: SiteMap, base: string): Router {
    const listeners = new Set<() => void>();
    const href = (path: string, anchor = ""): string =>
        base + encodePath(map.urlOf(path)) + (anchor ? `#${encodeURIComponent(anchor)}` : "");
    const notify = (): void => listeners.forEach((cb) => cb());
    return {
        current() {
            return {
                path: map.pathOf(location.pathname) ?? "",
                anchor: decode(location.hash.slice(1)),
            };
        },
        href,
        go(path, anchor, replace) {
            const url = href(path, anchor);
            if (replace) history.replaceState(null, "", url);
            else history.pushState(null, "", url);
            notify();
        },
        listen(cb) {
            listeners.add(cb);
            window.addEventListener("popstate", cb);
            return () => {
                listeners.delete(cb);
                window.removeEventListener("popstate", cb);
            };
        },
    };
}
