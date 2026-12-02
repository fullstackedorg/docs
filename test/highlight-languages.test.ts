import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
    highlight,
    highlightHtml,
    languageForEngine,
    languageForFence,
    languageForPath,
    type CodeLanguage,
    type Token,
} from "../src/highlight/highlight.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

const of = (tokens: Token[], kind: Token["kind"]) =>
    tokens.filter((t) => t.kind === kind).map((t) => t.text);
const joined = (tokens: Token[]) => tokens.map((t) => t.text).join("");

const SAMPLES: Record<CodeLanguage, string> = {
    typescript: `import type { A } from "./a.ts";\ninterface Props extends Base { n: number }\nconst re = /a+b/gi; // c\nexport const el = (p: Props) => <Card title="x" {...p} />;\n`,
    javascript:
        "const s = `x ${1 + 2}`;\nfunction f(a) { return a?.b ?? null; }\n/* block\ncomment */",
    json: '{ "a": [1, -2.5e3, true, null], "b": { "c": "d" } } // trailing',
    bash: "#!/bin/bash\nexport KEY=value\nFROM node:24\nRUN npm ci --omit=dev\necho \"$HOME ${X}\" 'q'",
    sql: "SELECT id, count(*)::int FROM users u WHERE u.id = $1 AND name ILIKE :n -- c\n/* x */",
    python: '@app.route("/")\nclass Foo(Base):\n    def f(self, x: int) -> str:\n        """doc"""\n        return f"{x}"  # c',
    go: 'package main\n\ntype User struct { Name string }\nfunc (u *User) Hello() error { return fmt.Errorf("x %d", 1) }',
    html: '<!doctype html>\n<div class="a" hidden><!-- c --><script>let a = 1;</script><style>p { color: red }</style>&amp;</div>',
    css: "@media (max-width: 600px) {\n  .a > b:hover, #id { color: #fff !important; margin: -1.5rem; --x: var(--y); }\n}",
    yaml: "# c\nkey: value\nlist:\n  - name: \"x\" # c\n    on: true\nanchor: &a 1\n[table]\nk = 'v'",
    markdown:
        "# Title\n> [!NOTE]\n> text\n\n- **bold** `code` [a](./b.md)\n\n```ts\nconst a = 1;\n```\n\n```\nopen fence",
    text: "plain <text> & stuff",
};

describe("syntax highlighting across languages", () => {
    it("is lossless for every language, including truncated and empty input", () => {
        for (const [lang, code] of Object.entries(SAMPLES) as Array<[CodeLanguage, string]>) {
            assert.equal(joined(highlight(code, lang)), code, lang);
            for (let cut = 0; cut < code.length; cut += 7) {
                const part = code.slice(0, cut);
                assert.equal(joined(highlight(part, lang)), part, `${lang} @${cut}`);
            }
            assert.deepEqual(highlight("", lang), []);
        }
    });

    it("is lossless over this repository's own sources and docs", () => {
        const files = [
            "src/highlight/highlight.ts",
            "src/react/ui-snippet-block.tsx",
            "src/styles.css",
            "app/viewer.tsx",
            "package.json",
            "README.md",
        ];
        for (const file of files) {
            const code = fs.readFileSync(path.join(ROOT, file), "utf-8");
            const tokens = highlight(code, languageForPath(file));
            assert.equal(joined(tokens), code, file);
            assert.ok(
                tokens.some((t) => t.kind),
                `${file}: something is highlighted`
            );
        }
    });

    it("tags HTML elements, attributes and embedded script / style", () => {
        const t = highlight(SAMPLES.html, "html");
        assert.deepEqual(of(t, "tag"), ["div", "script", "script", "style", "p", "style", "div"]);
        assert.deepEqual(of(t, "property"), ["class", "hidden", "color"]);
        assert.ok(of(t, "keyword").includes("let"));
        assert.deepEqual(of(t, "comment"), ["<!-- c -->"]);
    });

    it("tokenizes TypeScript types, JSX tags, regexes and members", () => {
        const t = highlight(SAMPLES.typescript, "typescript");
        assert.ok(of(t, "type").includes("Props"));
        assert.ok(of(t, "type").includes("number"));
        assert.ok(of(t, "tag").includes("<Card"));
        assert.ok(of(t, "string").includes("/a+b/gi"));
        const m = highlight("a.b.c(1) / 2 / 3", "typescript");
        assert.deepEqual(
            [of(m, "property"), of(m, "function"), of(m, "string")],
            [["b"], ["c"], []]
        );
    });

    it("tokenizes SQL case-insensitively with types, parameters and casts", () => {
        const t = highlight(SAMPLES.sql, "sql");
        assert.deepEqual(of(t, "keyword"), ["SELECT", "FROM", "WHERE", "AND", "ILIKE"]);
        assert.deepEqual(of(t, "type"), ["int"]);
        assert.deepEqual(of(t, "variable"), ["$1", ":n"]);
        assert.deepEqual(of(t, "function"), ["count"]);
        assert.deepEqual(of(t, "comment"), ["-- c", "/* x */"]);
    });

    it("tokenizes YAML / TOML keys, CSS properties and Markdown structure", () => {
        const y = highlight(SAMPLES.yaml, "yaml");
        assert.deepEqual(of(y, "property"), ["key", "list", "- name", "on", "anchor", "k"]);
        assert.deepEqual(of(y, "type"), ["[table]"]);
        const c = highlight(SAMPLES.css, "css");
        assert.deepEqual(of(c, "property"), ["color", "margin", "--x"]);
        assert.ok(of(c, "number").includes("#fff"));
        assert.ok(of(c, "type").includes(".a"));
        const md = highlight(SAMPLES.markdown, "markdown");
        assert.deepEqual(of(md, "tag"), ["# Title", "> [!NOTE]"]);
        assert.ok(of(md, "keyword").includes("const"), "fenced ts is highlighted");
        assert.ok(of(md, "variable").includes("[a](./b.md)"));
    });

    it("renders escaped HTML spans for markup outside React", () => {
        assert.equal(
            highlightHtml('a = "<b>"', "javascript"),
            'a <span class="tok-operator">=</span> <span class="tok-string">&quot;&lt;b&gt;&quot;</span>'
        );
    });
});

describe("highlight language resolution", () => {
    it("maps paths by extension and basename", () => {
        const cases: Array<[string, CodeLanguage]> = [
            ["src/a.ts", "typescript"],
            ["App.TSX", "typescript"],
            ["x.mts", "typescript"],
            ["x.cjs", "javascript"],
            ["tsconfig.jsonc", "json"],
            ["index.htm", "html"],
            ["icon.svg", "html"],
            ["a.css", "css"],
            ["q.sql", "sql"],
            ["m.py", "python"],
            ["main.go", "go"],
            ["run.sh", "bash"],
            [".env", "bash"],
            ["deploy/.env.test", "bash"],
            ["Dockerfile", "bash"],
            ["deploy/action-runner/Dockerfile", "bash"],
            [".gitmodules", "bash"],
            ["ci.yml", "yaml"],
            ["Cargo.toml", "yaml"],
            ["README.md", "markdown"],
            ["notes.markdown", "markdown"],
            ["LICENSE", "text"],
            ["a.unknown", "text"],
        ];
        for (const [p, lang] of cases) assert.equal(languageForPath(p), lang, p);
    });

    it("maps Managed Data engines and Markdown fences", () => {
        assert.equal(languageForEngine("postgresql"), "sql");
        assert.equal(languageForEngine("postgres"), "sql");
        assert.equal(languageForEngine("mongodb"), "json");
        assert.equal(languageForEngine("s3"), "json");
        assert.equal(languageForEngine("redis"), "bash");
        assert.equal(languageForEngine("other"), "text");
        assert.equal(languageForFence('ts title="x"'), "typescript");
        assert.equal(languageForFence("shell"), "bash");
        assert.equal(languageForFence("yml"), "yaml");
        assert.equal(languageForFence("mermaid"), "text");
        assert.equal(languageForFence(""), "text");
    });
});
