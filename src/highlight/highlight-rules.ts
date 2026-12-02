/**
 * @fullstacked/docs - Token rules of the syntax highlighter per language. Each language
 * is an ordered list of alternatives: at a given position the first rule that matches wins, and
 * the leftmost match in the text is always taken first (lib/highlight.ts).
 */

import type { CodeLanguage, Rule } from "./highlight.ts";
import {
    BASH_KEYWORDS,
    GO_KEYWORDS,
    GO_TYPES,
    PYTHON_KEYWORDS,
    PYTHON_TYPES,
    SQL_KEYWORDS,
    SQL_TYPES,
    TS_KEYWORDS,
    TS_TYPES,
    YAML_KEYWORDS,
    wordPattern,
} from "./highlight-keywords.ts";
import { CSS_RULES, HTML_RULES, MARKDOWN_RULES } from "./highlight-markup.ts";

const DOUBLE = String.raw`"(?:\\.|[^"\\\n])*"`;
const SINGLE = String.raw`'(?:\\.|[^'\\\n])*'`;
const BACKTICK = "`(?:\\\\.|[^`\\\\])*`";
const NUMBER = String.raw`\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b`;
const IDENT = String.raw`[A-Za-z_$][\w$]*`;
const C_COMMENT = String.raw`\/\/.*|\/\*[\s\S]*?\*\/`;
/** PascalCase identifiers that contain a lowercase letter (CONSTANTS are not types). */
const PASCAL = String.raw`\b[A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*\b`;
const MEMBER = `(?<=\\.)${IDENT}(?![\\w$]|\\s*\\()`;
const CALL = `${IDENT}(?=\\()`;
const C_OPERATOR = String.raw`=>|[=!]==?|&&|\|\||\?\?|\+\+|--|[+\-*%]=?|<=|>=|:=|=`;

/** A `/regex/` literal only where an expression may start (never after a value). */
const REGEX = String.raw`(?<=(?:^|[=(,:;!&|?{}\[]|\breturn|\btypeof)\s*)\/(?![/*\s])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n\[])+\/[dgimsuyv]*`;
/** JSX / TSX element names (`<div`, `</Card.Body`) where an expression may start. */
const JSX_TAG = String.raw`(?<=^|[\s(,;:?{}=>&|!\[])<\/?[A-Za-z][\w.:-]*(?=[\s/>])`;

function script(typed: boolean): Rule[] {
    return [
        ["comment", C_COMMENT],
        ["string", `${DOUBLE}|${SINGLE}`],
        ["string", BACKTICK],
        ["string", REGEX],
        ["tag", JSX_TAG],
        ["property", MEMBER],
        ["keyword", wordPattern(TS_KEYWORDS)],
        ["function", CALL],
        ["type", typed ? `${wordPattern(TS_TYPES)}|${PASCAL}` : PASCAL],
        ["number", NUMBER],
        ["operator", C_OPERATOR],
    ];
}

const PYTHON: Rule[] = [
    ["comment", "#.*"],
    ["string", `"""[\\s\\S]*?"""|'''[\\s\\S]*?'''`],
    ["string", `(?:\\b[rRbBuUfF]{1,2})?(?:${DOUBLE}|${SINGLE})`],
    ["function", String.raw`(?<=^[ \t]*)@[\w.]+`],
    ["property", MEMBER],
    ["keyword", wordPattern(PYTHON_KEYWORDS)],
    ["function", CALL],
    ["type", `${wordPattern(PYTHON_TYPES)}|${PASCAL}`],
    ["number", NUMBER],
    ["operator", String.raw`->|\*\*|\/\/|[=!<>]=|[+\-*/%]=?|=`],
];

const GO: Rule[] = [
    ["comment", C_COMMENT],
    ["string", `${DOUBLE}|${SINGLE}|${BACKTICK}`],
    ["property", MEMBER],
    ["keyword", wordPattern(GO_KEYWORDS)],
    ["function", CALL],
    ["type", `${wordPattern(GO_TYPES)}|(?<=\\btype\\s+)${IDENT}`],
    ["number", NUMBER],
    ["operator", String.raw`:=|<-|&&|\|\||[=!<>]=|[+\-*/%]=?|=`],
];

const BASH: Rule[] = [
    ["comment", String.raw`(?:^|(?<=\s))#.*`],
    ["string", String.raw`'[^']*'`],
    ["string", DOUBLE],
    ["variable", String.raw`\$\{[^}\n]*\}|\$\(|\$[A-Za-z_]\w*|\$[0-9@#?*!$]`],
    ["property", String.raw`(?<=^[ \t]*(?:export[ \t]+)?)[A-Za-z_][\w.]*(?==)`],
    ["keyword", wordPattern(BASH_KEYWORDS)],
    // Dockerfile instructions and Redis commands lead their line in upper case.
    ["keyword", String.raw`(?<=^[ \t]*)[A-Z][A-Z_]+\b(?!=)`],
    ["property", String.raw`(?<=\s)--?[A-Za-z][\w-]*`],
    ["number", NUMBER],
];

const JSON_RULES: Rule[] = [
    ["property", `${DOUBLE}(?=\\s*:)`],
    ["string", DOUBLE],
    ["keyword", "\\b(?:true|false|null)\\b"],
    ["number", String.raw`-?${NUMBER}`],
    ["comment", C_COMMENT],
];

const SQL: Rule[] = [
    ["comment", String.raw`--.*|\/\*[\s\S]*?\*\/`],
    ["string", "'(?:''|[^'])*'"],
    ["property", '"(?:""|[^"])*"|`[^`\\n]*`'],
    ["variable", String.raw`\$\d+|(?<![:\w]):[A-Za-z_]\w*|@\w+`],
    ["type", wordPattern(SQL_TYPES)],
    ["keyword", wordPattern(SQL_KEYWORDS)],
    ["function", String.raw`[A-Za-z_]\w*(?=\s*\()`],
    ["number", NUMBER],
    ["operator", String.raw`::|<>|!=|<=|>=|\|\||[=<>+\-*/%]`],
];

const YAML: Rule[] = [
    ["comment", String.raw`(?:^|(?<=\s))#.*`],
    ["type", String.raw`^[ \t]*\[\[?[^\]\n]*\]\]?(?=[ \t]*(?:#.*)?$)`],
    [
        "property",
        `(?<=^[ \\t]*(?:-[ \\t]+)?)(?:${DOUBLE}|${SINGLE}|[^\\s#:=\\[\\]{},'"][^:=\\n#]*?)(?=[ \\t]*[:=](?:[ \\t]|$))`,
    ],
    ["string", `${DOUBLE}|${SINGLE}`],
    ["variable", String.raw`(?<=^|\s)[&*][A-Za-z_][\w-]*`],
    ["keyword", `${wordPattern(YAML_KEYWORDS)}|^---$|^\\.\\.\\.$`],
    ["number", String.raw`-?${NUMBER}`],
];

export interface LanguageSpec {
    rules: Rule[];
    flags: string;
}

const SPECS: Record<CodeLanguage, LanguageSpec> = {
    typescript: { rules: script(true), flags: "gm" },
    javascript: { rules: script(false), flags: "gm" },
    json: { rules: JSON_RULES, flags: "gm" },
    bash: { rules: BASH, flags: "gm" },
    sql: { rules: SQL, flags: "gim" },
    python: { rules: PYTHON, flags: "gm" },
    go: { rules: GO, flags: "gm" },
    html: { rules: HTML_RULES, flags: "gim" },
    css: { rules: CSS_RULES, flags: "gm" },
    yaml: { rules: YAML, flags: "gm" },
    markdown: { rules: MARKDOWN_RULES, flags: "gm" },
    text: { rules: [], flags: "gm" },
};

export function languageSpec(lang: CodeLanguage): LanguageSpec {
    return SPECS[lang] ?? SPECS.text;
}
