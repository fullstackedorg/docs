/**
 * @fullstacked/docs - The FullStacked Markdown documentation renderer.
 *
 * `<MarkdownPreview>` renders a document (GFM, GitHub alerts, highlighted code, Mermaid, KaTeX,
 * live UI snippets) in any React page: a FullStacked project, the FullStacked Cloud Console or
 * any web app. Import `@fullstacked/docs/styles.css` (and `@fullstacked/docs/theme.css` when the
 * page has no Blueprint tokens). The string-level helpers work without React.
 */

export {
    MarkdownPreview,
    type MarkdownPreviewProps,
    type Submodule,
} from "./react/markdown-preview.tsx";
export { MermaidBlock } from "./react/mermaid-block.tsx";
export { UISnippetBlock } from "./react/ui-snippet-block.tsx";
export { DiagramModal, useFullscreenDialog } from "./react/diagram-modal.tsx";
export { Tokens, useCopy } from "./react/tokens.tsx";
export {
    configureRenderer,
    loadedKatex,
    loadKatex,
    renderMermaid,
    type RendererConfig,
} from "./markdown/lazy-libs.ts";
export { renderMarkdownHtml, type RenderOptions } from "./markdown/render.ts";
export { partitionMarkdown, type MarkdownBlock } from "./markdown/blocks.ts";
export {
    classifyLink,
    createSlugger,
    dirnameOf,
    isExternalHref,
    resolveRepoRelativePath,
    slugify,
    type LinkTarget,
} from "./markdown/links.ts";
export { hasMath, type KatexLike } from "./markdown/math.ts";
export {
    extractSnippetParts,
    generateSnippetHtml,
    snippetFence,
    type SnippetParts,
    type SnippetTheme,
} from "./markdown/snippet.ts";
export * from "./highlight/highlight.ts";

/** True for Markdown file paths (`.md`, `.markdown`). */
export function isMarkdownPath(path: string): boolean {
    return /\.(?:md|markdown)$/i.test(path);
}
