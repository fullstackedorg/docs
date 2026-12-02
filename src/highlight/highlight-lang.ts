/**
 * @fullstacked/docs - Which highlighting language applies to a repository path, a
 * Managed Data engine or a Markdown fence info string.
 */

import type { CodeLanguage } from "./highlight.ts";

const BY_EXTENSION: Record<string, CodeLanguage> = {
    ts: "typescript",
    tsx: "typescript",
    mts: "typescript",
    cts: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    json: "json",
    jsonc: "json",
    html: "html",
    htm: "html",
    xml: "html",
    svg: "html",
    css: "css",
    sql: "sql",
    py: "python",
    go: "go",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    env: "bash",
    yml: "yaml",
    yaml: "yaml",
    toml: "yaml",
    md: "markdown",
    markdown: "markdown",
};

/** Shell-like configuration files recognized by their whole basename. */
const SHELL_NAMES = new Set([
    "dockerfile",
    "makefile",
    ".gitmodules",
    ".gitignore",
    ".dockerignore",
    ".gitattributes",
    ".npmrc",
]);

/** The language of a repository file from its basename or extension (`text` when unknown). */
export function languageForPath(path: string): CodeLanguage {
    const base = (path.split("/").pop() ?? "").toLowerCase();
    if (SHELL_NAMES.has(base) || base.startsWith("dockerfile.") || base.endsWith(".dockerfile")) {
        return "bash";
    }
    if (base === ".env" || base.startsWith(".env.")) return "bash";
    const dot = base.lastIndexOf(".");
    if (dot < 0) return "text";
    return BY_EXTENSION[base.slice(dot + 1)] ?? "text";
}

/** Query and result language of a Managed Data engine (PostgreSQL, MongoDB, S3, P2P, Redis). */
export function languageForEngine(engine: string): CodeLanguage {
    const e = engine.toLowerCase();
    if (e.startsWith("postgres") || e === "pg" || e === "sql") return "sql";
    if (e.startsWith("mongo") || e === "s3" || e === "rustfs" || e === "p2p") return "json";
    if (e === "redis") return "bash";
    return "text";
}

const FENCE_ALIASES: Record<string, CodeLanguage> = {
    typescript: "typescript",
    javascript: "javascript",
    js: "javascript",
    node: "javascript",
    json5: "json",
    shell: "bash",
    console: "bash",
    shellsession: "bash",
    dotenv: "bash",
    docker: "bash",
    dockerfile: "bash",
    redis: "bash",
    postgres: "sql",
    postgresql: "sql",
    psql: "sql",
    pgsql: "sql",
    python: "python",
    golang: "go",
    vue: "html",
    scss: "css",
    less: "css",
    ini: "yaml",
};

/** The language of a Markdown fence from its info string (` ```ts title="x" ` is TypeScript). */
export function languageForFence(info: string): CodeLanguage {
    const word = (info.trim().split(/[\s{:]/)[0] ?? "").toLowerCase();
    if (!word) return "text";
    return FENCE_ALIASES[word] ?? BY_EXTENSION[word] ?? "text";
}
