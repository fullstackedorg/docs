/**
 * @fullstacked/docs - Lossless single-pass syntax highlighter. Splits code into comment,
 * string, keyword, number, variable, property, function, type, tag and operator tokens. Concatenating the token texts
 * always gives back the input exactly; unknown text stays plain. Rules live in
 * highlight-rules.ts (code) and highlight-markup.ts (HTML, CSS, Markdown).
 */

import { languageForEngine, languageForFence, languageForPath } from "./highlight-lang.ts";
import { setFenceResolver } from "./highlight-markup.ts";
import { languageSpec } from "./highlight-rules.ts";

export type CodeLanguage =
    | "typescript"
    | "javascript"
    | "json"
    | "bash"
    | "sql"
    | "python"
    | "go"
    | "html"
    | "css"
    | "yaml"
    | "markdown"
    | "text";

export type TokenKind =
    | "comment"
    | "string"
    | "keyword"
    | "number"
    | "variable"
    | "property"
    | "function"
    | "type"
    | "tag"
    | "operator";

export interface Token {
    text: string;
    kind?: TokenKind;
}

export type SubHighlight = (code: string, lang: CodeLanguage) => Token[];

/**
 * `[kind, pattern, inner?]`: `inner` re-splits the matched text (tags, embedded code), and its
 * tokens must join back to the match; otherwise the match is kept as one token of `kind`.
 */
export type Rule = [TokenKind | null, string, ((text: string, hl: SubHighlight) => Token[])?];

/** Above this size highlighting is skipped (the text renders plain). */
export const MAX_HIGHLIGHT_CHARS = 400_000;

interface Compiled {
    re: RegExp;
    /** Capture group index of each rule's outer group. */
    groups: number[];
    rules: Rule[];
}

const COMPILED = new Map<CodeLanguage, Compiled>();

function groupCount(pattern: string): number {
    return new RegExp(`${pattern}|`).exec("")!.length - 1;
}

function compiled(lang: CodeLanguage): Compiled {
    let c = COMPILED.get(lang);
    if (!c) {
        const spec = languageSpec(lang);
        const groups: number[] = [];
        let next = 1;
        for (const [, pattern] of spec.rules) {
            groups.push(next);
            next += 1 + groupCount(pattern);
        }
        const source = spec.rules.map(([, p]) => `(${p})`).join("|");
        c = { re: new RegExp(source || "(?!)", spec.flags), groups, rules: spec.rules };
        COMPILED.set(lang, c);
    }
    return c;
}

/** Appends a token, merging adjacent plain or same-kind texts. */
function push(out: Token[], token: Token): void {
    if (!token.text) return;
    const last = out[out.length - 1];
    if (last && last.kind === token.kind) last.text += token.text;
    else out.push(token.kind ? { text: token.text, kind: token.kind } : { text: token.text });
}

function matched(rule: Rule, text: string): Token[] {
    const [kind, , inner] = rule;
    if (inner) {
        const parts = inner(text, highlight);
        if (parts.map((t) => t.text).join("") === text) return parts;
    }
    return [kind ? { text, kind } : { text }];
}

export function highlight(code: string, lang: CodeLanguage): Token[] {
    const out: Token[] = [];
    if (!code) return out;
    if (code.length > MAX_HIGHLIGHT_CHARS) return [{ text: code }];
    const { re, groups, rules } = compiled(lang);
    let last = 0;
    // matchAll iterates a copy of the regex, so nested calls (embedded code) never share state.
    for (const m of code.matchAll(re)) {
        if (m[0] === "") continue;
        if (m.index > last) push(out, { text: code.slice(last, m.index) });
        const i = groups.findIndex((g) => m[g] !== undefined);
        for (const t of matched(rules[i]!, m[0])) push(out, t);
        last = m.index + m[0].length;
    }
    if (last < code.length) push(out, { text: code.slice(last) });
    return out;
}

const ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

export function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** Highlighted HTML (`<span class="tok-...">`) for markup rendered outside React. */
export function highlightHtml(code: string, lang: CodeLanguage): string {
    return highlight(code, lang)
        .map((t) =>
            t.kind ? `<span class="tok-${t.kind}">${escapeHtml(t.text)}</span>` : escapeHtml(t.text)
        )
        .join("");
}

/** The highlighting language of a sample language tab (cURL samples are shell). */
export function codeLanguage(lang: "curl" | "typescript" | "python" | "go"): CodeLanguage {
    return lang === "curl" ? "bash" : lang;
}

export { languageForEngine, languageForFence, languageForPath };

setFenceResolver(languageForFence);
