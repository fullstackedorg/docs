/**
 * @fullstacked/docs - Live HTML/CSS/JS UI snippets in Markdown.
 *
 * Fences ```html preview, ```html:preview, ```html-preview, ```html/css/js, ```ui,
 * ```ui-snippet and ```snippet (optional `title="..."` or trailing title) and the
 * `<snippet>`, `<ui-preview>`, `<ui>` tags are split into `{ html, css, js }` and rendered in a
 * sandboxed iframe document (`sandbox="allow-scripts allow-modals"`, opaque origin, no network)
 * that reports its height, uncaught errors and unhandled Escape presses (to leave fullscreen) to
 * the host page through postMessage.
 */

export interface SnippetParts {
    html: string;
    css: string;
    js: string;
}

export type SnippetTheme = "dark" | "light";

const FENCE = /^(?:html[\s:-]?preview|html\/css\/js|ui-snippet|ui|snippet)(?=$|\s|[{:])/i;

/** The snippet title of a fence info string, or null when the fence is not a snippet. */
export function snippetFence(info: string): { title: string } | null {
    const trimmed = info.trim();
    const m = FENCE.exec(trimmed);
    if (!m) return null;
    const rest = trimmed.slice(m[0].length).replace(/^[\s:]+/, "");
    const quoted = /title\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/i.exec(rest);
    const title = quoted ? (quoted[1] ?? quoted[2] ?? quoted[3] ?? "") : rest;
    return { title: title.trim() };
}

export const SNIPPET_TAGS = ["snippet", "ui-preview", "ui"] as const;

/** Splits raw snippet markup into its markup, `<style>` and inline `<script>` contents. */
export function extractSnippetParts(raw: string): SnippetParts {
    const css: string[] = [];
    const js: string[] = [];
    let html = raw.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, body: string) => {
        css.push(body.trim());
        return "";
    });
    html = html.replace(
        /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
        (whole, attrs: string, body: string) => {
            if (/\bsrc\s*=/.test(attrs)) return whole;
            js.push(body.trim());
            return "";
        }
    );
    return { html: html.trim(), css: css.join("\n\n"), js: js.join("\n\n") };
}

/** Keeps author text from closing the surrounding element of the generated document. */
function guard(text: string, tag: "script" | "style"): string {
    return text.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);
}

const THEMES: Record<SnippetTheme, { bg: string; fg: string; scheme: string }> = {
    dark: { bg: "#0b101b", fg: "#f8fafc", scheme: "dark" },
    light: { bg: "#ffffff", fg: "#0f172a", scheme: "light" },
};

/** The iframe `srcdoc`: theme base styles, the snippet, height + error + Escape reporting. */
export function generateSnippetHtml(
    opts: SnippetParts & { theme: SnippetTheme; id: string }
): string {
    const t = THEMES[opts.theme];
    const id = JSON.stringify(opts.id);
    const csp =
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "img-src data: blob: https:; font-src data: https:; media-src data: blob: https:";
    return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root { color-scheme: ${t.scheme}; }
html, body { margin: 0; background: ${t.bg}; color: ${t.fg}; }
body { padding: 16px; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
</style>
<style>${guard(opts.css, "style")}</style>
<script>
(function () {
  var id = ${id};
  function send(msg) { msg.id = id; parent.postMessage(msg, "*"); }
  window.addEventListener("error", function (e) {
    send({ type: "ui-snippet-error", error: String(e.message || e.error || "Script error") });
  });
  window.addEventListener("unhandledrejection", function (e) {
    send({ type: "ui-snippet-error", error: "Unhandled rejection: " + String(e.reason) });
  });
  // Keys never reach the host page from inside the frame; a snippet that handles Escape itself
  // calls preventDefault() and keeps it.
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !e.defaultPrevented) send({ type: "ui-snippet-escape" });
  });
  function size() {
    send({ type: "ui-snippet-resize", height: document.body.getBoundingClientRect().height });
  }
  window.addEventListener("load", size);
  document.addEventListener("DOMContentLoaded", function () {
    size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(document.body);
  });
})();
</script>
</head><body>
${opts.html}
<script>${guard(opts.js, "script")}</script>
</body></html>`;
}

/** Clamped iframe height reported by a snippet. */
export function snippetHeight(reported: unknown): number | null {
    const n = Number(reported);
    return Number.isFinite(n) && n > 0 ? Math.min(Math.ceil(n), 4000) : null;
}
