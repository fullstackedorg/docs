/**
 * @fullstacked/docs - Repository-aware Markdown links: heading
 * anchors, files resolved against the directory of the open document, submodule paths and
 * external URLs. Heading ids follow GitHub's slugs so `docs/x.md#some-heading` links work.
 */

export type LinkTarget =
    | { kind: "anchor"; anchor: string }
    | { kind: "file"; path: string; anchor: string }
    | { kind: "submodule"; path: string; browseUrl: string | null }
    | { kind: "external"; href: string }
    | { kind: "none" };

const SAFE_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:", "ftp:"]);

export function dirnameOf(path: string): string {
    const i = path.lastIndexOf("/");
    return i < 0 ? "" : path.slice(0, i);
}

function decode(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

/** True for `scheme:` and protocol-relative (`//host`) URLs. */
export function isExternalHref(href: string): boolean {
    return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//");
}

/**
 * Resolves `href` (`./install.md`, `../a/b.md#x`, `/docs/c.md`, `#x`) against the directory of
 * `currentPath`. Null for external URLs and paths that climb above the repository root.
 */
export function resolveRepoRelativePath(
    currentPath: string,
    href: string
): { path: string; anchor: string } | null {
    if (isExternalHref(href)) return null;
    const hashAt = href.indexOf("#");
    const target = (hashAt < 0 ? href : href.slice(0, hashAt)).split("?")[0]!;
    const anchor = hashAt < 0 ? "" : decode(href.slice(hashAt + 1));
    if (!target) return { path: currentPath, anchor };
    const rooted = target.startsWith("/");
    const segments = rooted ? [] : dirnameOf(currentPath).split("/").filter(Boolean);
    for (const part of target.split("/")) {
        if (!part || part === ".") continue;
        if (part === "..") {
            if (!segments.length) return null;
            segments.pop();
        } else segments.push(decode(part));
    }
    return { path: segments.join("/"), anchor };
}

/** What clicking `href` inside the document at `currentPath` should do. */
export function classifyLink(
    href: string | null | undefined,
    currentPath: string,
    submodules: ReadonlyArray<{ path: string; browseUrl: string | null }> = []
): LinkTarget {
    const h = (href ?? "").trim();
    if (!h) return { kind: "none" };
    if (h.startsWith("#")) return { kind: "anchor", anchor: decode(h.slice(1)) };
    if (isExternalHref(h)) {
        if (h.startsWith("//")) return { kind: "external", href: `https:${h}` };
        const scheme = /^[a-z][a-z0-9+.-]*:/i.exec(h)![0].toLowerCase();
        return SAFE_SCHEMES.has(scheme) ? { kind: "external", href: h } : { kind: "none" };
    }
    const resolved = resolveRepoRelativePath(currentPath, h);
    if (!resolved || !resolved.path) return { kind: "none" };
    const sub = submodules.find(
        (s) => resolved.path === s.path || resolved.path.startsWith(`${s.path}/`)
    );
    if (sub) return { kind: "submodule", path: sub.path, browseUrl: sub.browseUrl };
    return { kind: "file", path: resolved.path, anchor: resolved.anchor };
}

/** GitHub-style heading slug: lower case, punctuation dropped, each space a hyphen. */
export function slugify(text: string): string {
    return text
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
        .replace(/\s/g, "-");
}

/** Slugs unique within one document (`intro`, `intro-1`, `intro-2`). */
export function createSlugger(): (text: string) => string {
    const seen = new Map<string, number>();
    return (text) => {
        const base = slugify(text) || "section";
        const n = seen.get(base);
        seen.set(base, (n ?? -1) + 1);
        return n === undefined ? base : `${base}-${n + 1}`;
    };
}

const ENTITIES: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
};

/** The visible text of rendered inline HTML (for heading slugs). */
export function plainText(html: string): string {
    return html
        .replace(/<[^>]*>/g, "")
        .replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e);
}
