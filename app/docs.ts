/**
 * @fullstacked/docs viewer - Documents of a folder, wherever they come from: the folder itself
 * (the `docs` CLI, through node:fs) or a site built by `docs build` (fetched). Paths are
 * relative to the folder (`guide/intro.md`).
 */

export interface DocFile {
    path: string;
    /** Changes whenever the file does (mtime and size), "" when it never changes. */
    version: string;
    /** First heading, when known (built sites). */
    title?: string;
}

export interface DocsSource {
    /** Polls for changes (the CLI); a built site never changes under the page. */
    live: boolean;
    list(): Promise<DocFile[]>;
    /** Null when the file does not exist. */
    version(path: string): Promise<string | null>;
    read(path: string): Promise<string>;
    /** URL of a file of the folder (document images). */
    loadImage(path: string): Promise<string>;
    /** Link targets as published (built sites, see renderMarkdownHtml's linkHref). */
    linkHref?: (href: string, currentPath: string) => string | null;
    /** "Edit" link of a document, when the folder's repository is known. */
    editUrl?: (path: string) => string | null;
}

export function isMarkdown(path: string): boolean {
    return /\.(?:md|markdown)$/i.test(path);
}

/** `index.md` or `README.md`: the document of its folder. */
export function isIndex(path: string): boolean {
    return /(?:^|\/)(?:index|readme)\.(?:md|markdown)$/i.test(path);
}

/** At each level: the folder's index document, then folders, then files by name. */
export function comparePaths(a: string, b: string): number {
    const pa = a.split("/");
    const pb = b.split("/");
    for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
        if (pa[i] === pb[i]) continue;
        const aFile = i === pa.length - 1;
        const bFile = i === pb.length - 1;
        const aIndex = aFile && isIndex(pa[i]!);
        const bIndex = bFile && isIndex(pb[i]!);
        if (aIndex !== bIndex) return aIndex ? -1 : 1;
        if (aFile !== bFile) return aFile ? 1 : -1;
        return pa[i]!.localeCompare(pb[i]!, undefined, { sensitivity: "base", numeric: true });
    }
    return pa.length - pb.length;
}

/** The document opened first: README or index at the top, else the first one. */
export function defaultDocument(files: DocFile[]): string | null {
    const top = files.filter((f) => !f.path.includes("/"));
    const named = (re: RegExp) => top.find((f) => re.test(f.path))?.path;
    return named(/^readme\.md$/i) ?? named(/^index\.md$/i) ?? files[0]?.path ?? null;
}
