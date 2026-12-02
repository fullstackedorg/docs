/**
 * @fullstacked/docs viewer - The folder of the `docs` CLI, read through node:fs: the CLI links
 * it at /docs of the context root (bin/docs.js).
 */

import fs from "node:fs";
import { comparePaths, isMarkdown, type DocFile, type DocsSource } from "./docs.ts";

const ROOT = "/docs";
/** Folders never walked: dependencies, build outputs, dot and underscore folders. */
const SKIP = new Set(["node_modules", "out", "dist"]);
/** Walk budget, so a huge folder still answers every poll. */
const MAX_ENTRIES = 20_000;

function abs(path: string): string {
    return path ? `${ROOT}/${path}` : ROOT;
}

async function version(path: string): Promise<string | null> {
    try {
        const s = await fs.promises.stat(abs(path));
        return s.isDirectory() ? null : `${s.mtimeMs}:${s.size}`;
    } catch {
        return null;
    }
}

/**
 * Every Markdown file with its version. Walked one level at a time: the runtime's recursive
 * readdir does not enter a linked root and would walk node_modules.
 */
async function list(): Promise<DocFile[]> {
    const found: string[] = [];
    const dirs = [""];
    let seen = 0;
    while (dirs.length && seen < MAX_ENTRIES) {
        const dir = dirs.shift()!;
        let entries: { name: string; isDirectory(): boolean }[];
        try {
            entries = await fs.promises.readdir(abs(dir), { withFileTypes: true });
        } catch {
            continue;
        }
        for (const e of entries) {
            seen++;
            if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
            const path = dir ? `${dir}/${e.name}` : e.name;
            if (e.isDirectory()) {
                if (!SKIP.has(e.name)) dirs.push(path);
            } else if (isMarkdown(e.name)) found.push(path);
        }
    }
    found.sort(comparePaths);
    const versions = await Promise.all(found.map(version));
    return found.flatMap((path, i) => (versions[i] ? [{ path, version: versions[i] }] : []));
}

const IMAGE_TYPES: Record<string, string> = {
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    ico: "image/x-icon",
};

export const fsSource: DocsSource = {
    live: true,
    list,
    version,
    async read(path) {
        return (await fs.promises.readFile(abs(path), { encoding: "utf-8" })) as string;
    },
    async loadImage(path) {
        const data = (await fs.promises.readFile(abs(path))) as Uint8Array;
        const ext = path.split(".").pop()?.toLowerCase() ?? "";
        const type = IMAGE_TYPES[ext] ?? "application/octet-stream";
        return URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }));
    },
};
