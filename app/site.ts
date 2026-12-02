/**
 * @fullstacked/docs - URLs of a site built by `docs build`, shared by the generator (Node) and
 * the published page, so links mean the same before and after the page's script runs.
 *
 *   guide/intro.md   -> <base>guide/intro      (file guide/intro.html)
 *   guide/index.md   -> <base>guide/           (file guide/index.html)
 *   guide/README.md  -> <base>guide/           (unless guide/index.md exists)
 *
 * Static hosts (GitHub Pages) serve `guide/intro` from `guide/intro.html`, so the URLs of
 * Jekyll sites (`/guide/intro`, `/guide/intro.html`) keep working.
 */

import { isExternalHref, resolveRepoRelativePath } from "../src/markdown/links.ts";
import { isMarkdown } from "./docs.ts";

export interface SiteData {
    title: string;
    description: string;
    /** Path of the site on its host: "/" or "/<repo>/". */
    base: string;
    /** Origin and base, for canonical URLs and the sitemap (https://docs.example.org/). */
    url: string | null;
    /** The folder in its Git repository: files outside the site link there. */
    repo: { blob: string; prefix: string } | null;
    pages: { path: string; title: string }[];
}

/** What a page embeds: the site and its own document (null for the 404 page). */
export interface PageData {
    site: SiteData;
    path: string | null;
    source: string | null;
}

export interface SiteMap {
    /** URL path of a document, relative to the base ("guide/intro", "guide/", ""). */
    urlOf(path: string): string;
    /** The document of a location pathname, null when there is none. */
    pathOf(pathname: string): string | null;
    linkHref(href: string, currentPath: string): string | null;
    editUrl(path: string): string | null;
}

/** The file a URL path is written to ("guide/" -> "guide/index.html"). */
export function fileOf(urlPath: string): string {
    return urlPath === "" || urlPath.endsWith("/") ? `${urlPath}index.html` : `${urlPath}.html`;
}

function dirOf(path: string): string {
    const i = path.lastIndexOf("/");
    return i < 0 ? "" : path.slice(0, i + 1);
}

export function createSiteMap(site: SiteData): SiteMap {
    const paths = new Set(site.pages.map((p) => p.path));
    const urls = new Map<string, string>();
    const byUrl = new Map<string, string>();
    for (const { path } of site.pages) {
        const dir = dirOf(path);
        const name = path.slice(dir.length);
        const folderDoc =
            /^index\.(?:md|markdown)$/i.test(name) ||
            (/^readme\.(?:md|markdown)$/i.test(name) &&
                !paths.has(`${dir}index.md`) &&
                !paths.has(`${dir}index.markdown`));
        const url = folderDoc ? dir : path.replace(/\.(?:md|markdown)$/i, "");
        urls.set(path, url);
        byUrl.set(url, path);
    }

    const urlOf = (path: string): string => urls.get(path) ?? path;
    const docOf = (path: string): string | null => {
        if (paths.has(path)) return path;
        const dir = path === "" || path.endsWith("/") ? path : `${path}/`;
        return byUrl.get(dir) ?? null;
    };

    return {
        urlOf,
        pathOf(pathname) {
            let p = pathname.startsWith(site.base) ? pathname.slice(site.base.length) : pathname;
            try {
                p = decodeURIComponent(p);
            } catch {
                return null;
            }
            p = p.replace(/^\/+/, "").replace(/\.html$/i, "");
            if (p === "index" || p.endsWith("/index")) p = p.slice(0, -"index".length);
            return byUrl.get(p) ?? byUrl.get(`${p}/`) ?? null;
        },
        linkHref(href, currentPath) {
            if (!href || href.startsWith("#") || isExternalHref(href)) return null;
            const prefix = site.repo?.prefix ?? "";
            const resolved = resolveRepoRelativePath(prefix + currentPath, href);
            if (!resolved) return null;
            const hash = resolved.anchor ? `#${encodeURIComponent(resolved.anchor)}` : "";
            if (resolved.path === prefix.replace(/\/$/, "") || resolved.path.startsWith(prefix)) {
                const inSite = resolved.path.slice(prefix.length);
                const doc = docOf(inSite);
                if (doc) return site.base + encodePath(urlOf(doc)) + hash;
                // Images and other files of the folder are published next to the pages.
                if (inSite && !isMarkdown(inSite)) return site.base + encodePath(inSite) + hash;
            }
            return site.repo ? site.repo.blob + encodePath(resolved.path) + hash : null;
        },
        editUrl(path) {
            if (!site.repo) return null;
            return site.repo.blob.replace("/blob/", "/edit/") + encodePath(site.repo.prefix + path);
        },
    };
}

function encodePath(path: string): string {
    return path.split("/").map(encodeURIComponent).join("/");
}
