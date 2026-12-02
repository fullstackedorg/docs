/**
 * @fullstacked/docs - Splits a Markdown document into prose (rendered by `marked`) and
 * the interactive blocks rendered by components: ```mermaid diagrams and UI snippets (fences
 * and `<snippet>` / `<ui-preview>` / `<ui>` tags). Fences are tracked so a ```mermaid example
 * inside a longer ```` fence stays code.
 */

import { SNIPPET_TAGS, snippetFence } from "./snippet.ts";

export type MarkdownBlock =
    | { type: "markdown"; text: string }
    | { type: "mermaid"; code: string }
    | { type: "snippet"; raw: string; title: string };

const OPEN_FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const OPEN_TAG = new RegExp(`^ {0,3}<(${SNIPPET_TAGS.join("|")})(\\s[^>]*)?>(.*)$`, "i");

function closesFence(line: string, fence: string): boolean {
    const m = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
    return !!m && m[1]![0] === fence[0] && m[1]!.length >= fence.length;
}

function titleOf(attrs: string | undefined): string {
    const m = /title\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs ?? "");
    return (m?.[1] ?? m?.[2] ?? "").trim();
}

export function partitionMarkdown(src: string): MarkdownBlock[] {
    const lines = src.split("\n");
    const blocks: MarkdownBlock[] = [];
    let prose: string[] = [];
    const flush = (): void => {
        if (prose.join("").trim()) blocks.push({ type: "markdown", text: prose.join("\n") });
        prose = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const fence = OPEN_FENCE.exec(line);
        if (fence && !(fence[1]![0] === "`" && fence[2]!.includes("`"))) {
            let end = i + 1;
            while (end < lines.length && !closesFence(lines[end]!, fence[1]!)) end++;
            const body = lines.slice(i + 1, end).join("\n");
            const info = fence[2]!.trim();
            const snippet = snippetFence(info);
            if (/^mermaid\b/i.test(info) || snippet) {
                flush();
                blocks.push(
                    snippet
                        ? { type: "snippet", raw: body, title: snippet.title }
                        : { type: "mermaid", code: body }
                );
            } else prose.push(...lines.slice(i, end + 1));
            i = end;
            continue;
        }
        const tag = OPEN_TAG.exec(line);
        if (tag) {
            const name = tag[1]!.toLowerCase();
            const close = new RegExp(`</${name}\\s*>`, "i");
            const parts = [tag[3]!];
            let end = i;
            while (!close.test(parts[parts.length - 1]!) && end + 1 < lines.length) {
                parts.push(lines[++end]!);
            }
            const raw = parts.join("\n").replace(new RegExp(`</${name}\\s*>[\\s\\S]*$`, "i"), "");
            flush();
            blocks.push({ type: "snippet", raw: raw.trim(), title: titleOf(tag[2]) });
            i = end;
            continue;
        }
        prose.push(line);
    }
    flush();
    return blocks;
}
