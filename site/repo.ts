/**
 * @fullstacked/docs build - What a site knows about its folder without configuration: title
 * and description (Jekyll's _config.yml, else the first heading), public URL (CNAME), and the
 * Git repository the folder belongs to (GitHub Actions' environment, else git itself).
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** `title:` and `description:` of a Jekyll _config.yml (one-line values only). */
export function jekyllConfig(dir: string): { title?: string; description?: string } {
    let text: string;
    try {
        text = fs.readFileSync(path.join(dir, "_config.yml"), "utf-8");
    } catch {
        return {};
    }
    const value = (key: string): string | undefined => {
        const m = new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, "m").exec(text);
        return m?.[1]?.replace(/^(["'])(.*)\1$/, "$2") || undefined;
    };
    return { title: value("title"), description: value("description") };
}

/** https://<CNAME>/ when the folder has a GitHub Pages CNAME file. */
export function cnameUrl(dir: string): string | null {
    try {
        const host = fs.readFileSync(path.join(dir, "CNAME"), "utf-8").trim().split(/\s/)[0];
        return host ? `https://${host}/` : null;
    } catch {
        return null;
    }
}

function git(dir: string, ...args: string[]): string | null {
    try {
        return execFileSync("git", ["-C", dir, ...args], {
            encoding: "utf-8",
            stdio: ["ignore", "pipe", "ignore"],
        }).trim();
    } catch {
        return null;
    }
}

/** https form of a remote: git@github.com:o/r.git -> https://github.com/o/r */
export function webUrlOfRemote(remote: string): string | null {
    const scp = /^[\w.-]+@([^:]+):(.+?)(?:\.git)?\/?$/.exec(remote);
    if (scp) return `https://${scp[1]}/${scp[2]}`;
    try {
        const u = new URL(remote);
        if (!/^(https?|ssh|git):$/.test(u.protocol)) return null;
        return `https://${u.hostname}${u.pathname.replace(/\.git\/?$/, "").replace(/\/$/, "")}`;
    } catch {
        return null;
    }
}

/**
 * The folder in its repository: `blob` (https://github.com/o/r/blob/<branch>/) and `prefix`
 * (the folder's path in the repository, "docs/"). `override` is a blob URL of the folder's
 * repository root.
 */
export function detectRepo(
    dir: string,
    override?: string
): { blob: string; prefix: string } | null {
    const top = git(dir, "rev-parse", "--show-toplevel");
    const rel = top ? path.relative(top, dir).split(path.sep).join("/") : "";
    const prefix = rel && !rel.startsWith("..") ? `${rel}/` : "";
    if (override) return { blob: override.endsWith("/") ? override : `${override}/`, prefix };
    const env = process.env;
    let web: string | null = null;
    let branch: string | null = null;
    if (env.GITHUB_REPOSITORY && env.GITHUB_SERVER_URL) {
        web = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}`;
        branch = env.GITHUB_REF_NAME || null;
    }
    if (!web) {
        const remote = git(dir, "remote", "get-url", "origin");
        web = remote ? webUrlOfRemote(remote) : null;
    }
    if (!web || !top) return null;
    branch ??= git(dir, "rev-parse", "--abbrev-ref", "HEAD");
    if (!branch || branch === "HEAD") branch = "main";
    return { blob: `${web}/blob/${branch}/`, prefix };
}
