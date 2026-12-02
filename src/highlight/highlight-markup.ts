/**
 * @fullstacked/docs - Markup rules of the syntax highlighter: HTML (tags, attributes,
 * embedded <script> / <style>), CSS and Markdown (with highlighted fenced code). Every inner
 * splitter is lossless: the texts of the tokens it returns always join back to its input.
 */

import type { CodeLanguage, Rule, SubHighlight, Token } from "./highlight.ts";

const DOUBLE = String.raw`"(?:\\.|[^"\\\n])*"`;
const SINGLE = String.raw`'(?:\\.|[^'\\\n])*'`;

/** `<name attr="v" flag>`: name as tag, attribute names as properties, values as strings. */
export function splitTag(text: string): Token[] {
    const head = /^<\/?/.exec(text)![0];
    const name = /^[^\s/>]*/.exec(text.slice(head.length))![0];
    const out: Token[] = [{ text: head }, { text: name, kind: "tag" }];
    const re = /("[^"]*"|'[^']*')|([^\s"'=/>]+)|=([^\s"'=<>`]+)|([\s\S])/g;
    const rest = text.slice(head.length + name.length);
    for (let m = re.exec(rest); m; m = re.exec(rest)) {
        if (m[1]) out.push({ text: m[1], kind: "string" });
        else if (m[2]) out.push({ text: m[2], kind: "property" });
        else if (m[3]) out.push({ text: "=" }, { text: m[3], kind: "string" });
        else out.push({ text: m[0] });
    }
    return out;
}

/** `<script ...>body</script>` / `<style ...>body</style>` with the body in its own language. */
function embedded(lang: CodeLanguage) {
    return (text: string, hl: SubHighlight): Token[] => {
        const open = /^<[^>]*>/.exec(text)![0];
        const close = /<\/[^>]*>$/.exec(text)![0];
        const body = text.slice(open.length, text.length - close.length);
        return [...splitTag(open), ...hl(body, lang), ...splitTag(close)];
    };
}

export const HTML_RULES: Rule[] = [
    ["comment", "<!--[\\s\\S]*?-->"],
    ["keyword", "<!doctype[^>]*>"],
    [null, String.raw`<script\b[^>]*>[\s\S]*?<\/script\s*>`, embedded("javascript")],
    [null, String.raw`<style\b[^>]*>[\s\S]*?<\/style\s*>`, embedded("css")],
    [null, String.raw`<\/?[A-Za-z][\w:.-]*(?:"[^"]*"|'[^']*'|[^'">])*>`, splitTag],
    ["keyword", "&(?:#\\d+|#x[\\da-f]+|\\w+);"],
];

const CSS_TAIL = "(?=[^{};\\n]*\\{)";

export const CSS_RULES: Rule[] = [
    ["comment", String.raw`\/\*[\s\S]*?\*\/`],
    ["string", `${DOUBLE}|${SINGLE}`],
    ["keyword", String.raw`@[\w-]+|!important\b`],
    ["property", String.raw`(?<=^|[{;\s])-{0,2}[A-Za-z_][\w-]*(?=\s*:(?!:)[^{}\n]*(?:;|\}|$))`],
    ["variable", String.raw`--[\w-]+`],
    ["type", `[.#][A-Za-z_][\\w-]*${CSS_TAIL}`],
    ["tag", `(?<=^|[\\s,>+~}])[a-z][\\w-]*${CSS_TAIL}`],
    ["function", String.raw`[\w-]+(?=\()`],
    ["number", String.raw`#[\da-fA-F]{3,8}\b|(?<![\w-])-?(?:\d+\.?\d*|\.\d+)(?:%|[a-z]+\b)?`],
];

/** Fenced block: the fence lines stay muted, the body is highlighted in the fence language. */
function fence(text: string, hl: SubHighlight): Token[] {
    const firstNl = text.indexOf("\n");
    const opener = firstNl < 0 ? text : text.slice(0, firstNl + 1);
    const rest = firstNl < 0 ? "" : text.slice(firstNl + 1);
    const closeMatch = /(^|\n)([ \t]*(?:`{3,}|~{3,})[ \t]*)$/.exec(rest);
    const close = closeMatch ? closeMatch[2]! : "";
    const body = rest.slice(0, rest.length - close.length);
    const info = opener.replace(/^[ \t]*(?:`{3,}|~{3,})/, "").trim();
    const indent = opener.length - opener.trimStart().length;
    const out: Token[] = [];
    if (indent) out.push({ text: opener.slice(0, indent) });
    out.push({ text: opener.slice(indent), kind: "comment" });
    out.push(...hl(body, info ? langOfFence(info) : "text"));
    if (close) out.push({ text: close, kind: "comment" });
    return out;
}

let langOfFence: (info: string) => CodeLanguage = () => "text";

/** Wired by highlight.ts (keeps the language tables in one module without an import cycle). */
export function setFenceResolver(fn: (info: string) => CodeLanguage): void {
    langOfFence = fn;
}

export const MARKDOWN_RULES: Rule[] = [
    [
        null,
        String.raw`^[ \t]{0,3}(?:\x60{3,}|~{3,})[^\n]*(?:\n(?:[\s\S]*?\n)??[ \t]{0,3}(?:\x60{3,}|~{3,})[ \t]*(?=\n|$(?![\s\S]))|\n[\s\S]*)?`,
        fence,
    ],
    ["comment", "<!--[\\s\\S]*?-->"],
    ["tag", String.raw`^[ \t]{0,3}#{1,6}(?=[ \t]|$).*`],
    ["tag", String.raw`^[ \t]*>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]`],
    ["comment", String.raw`^[ \t]*>+|^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$`],
    ["keyword", String.raw`^[ \t]*(?:[-*+]|\d+[.)])(?=[ \t])`],
    ["string", "``[^\\n]*?``|`[^`\\n]+`"],
    ["variable", String.raw`!?\[[^\]\n]*\]\([^)\n]*\)|<https?:\/\/[^>\s]+>`],
    ["keyword", String.raw`\*\*[^*\n]+\*\*|__[^_\n]+__|(?<![\w*])\*[^*\s][^*\n]*\*(?![\w*])`],
];
