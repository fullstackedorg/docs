# @fullstacked/docs

The Markdown docs renderer of [FullStacked](https://fullstacked.org), in three forms:

- **A React component** to render docs in any FullStacked project or web app. The FullStacked Cloud Console uses it for repository docs.
- **The `docs` CLI**, which opens a folder's docs in your browser and re-renders them as you edit. Use it to read the docs of a project before you commit them.
- **`docs build`**, which turns the same folder into a static site for GitHub Pages or any static host. [docs.fullstacked.org](https://docs.fullstacked.org) is built with it.

All three use the same renderer:

- GitHub Flavored Markdown with heading anchors and [GitHub alerts](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts) (`> [!NOTE]`)
- Highlighted code fences with a Copy button
- [Mermaid](https://mermaid.js.org) diagrams, with zoom and a fullscreen viewer
- [KaTeX](https://katex.org) math: `$...$`, `$$...$$`, `\(...\)`, `\[...\]` and ` ```math ` fences
- Live HTML/CSS/JS UI snippets (` ```html preview `), sandboxed in an iframe
- Links that resolve against the repository: other documents, headings and submodules

## Read docs in the browser

```sh
npm install -g @fullstacked/docs
```

```sh
docs            # the Markdown documents of the current folder
docs ./docs     # another folder
docs README.md  # one file (its folder is listed too)
```

The page lists every Markdown file of the folder (skipping `node_modules` and dot folders) and opens `README.md` or `index.md` first. It checks for changes every second: edits, new files and deleted files show up without a reload. Links to other files open in the viewer, and non-Markdown files are shown as highlighted text.

| Option          | Does                                                     |
| :-------------- | :------------------------------------------------------- |
| `--port <n>`    | First port to try (default 9000)                         |
| `-n, --no-open` | Serve without opening the browser (open the printed URL) |
| `-v, --version` | Print the version                                        |
| `-h, --help`    | Print the help                                           |

The viewer is a FullStacked project, run by the [`fullstacked`](https://www.npmjs.com/package/fullstacked) CLI: no server to set up. Stop it with Ctrl+C.

## Publish docs as a site

```sh
docs build docs --out _site
```

Every document becomes a page, rendered ahead of time, so it reads, indexes and links without JavaScript. Then the page's script takes over: the next documents open in place, and Mermaid diagrams and UI snippets come alive. URLs are clean and stay compatible with Jekyll's:

| Document          | URL                     | File               |
| :---------------- | :---------------------- | :----------------- |
| `index.md`        | `/`                     | `index.html`       |
| `guide/intro.md`  | `/guide/intro`          | `guide/intro.html` |
| `guide/index.md`  | `/guide/`               | `guide/index.html` |
| `guide/README.md` | `/guide/` (no index.md) | `guide/index.html` |

Links between documents (`[setup](guide/intro.md#setup)`) point to their pages. Links to images and other files of the folder point to their copies on the site. Links to anything else in the repository (`../LICENSE`) point to GitHub. The build also writes a `404.html`, a `sitemap.xml` (when the URL is known) and `.nojekyll`, and skips dot and underscore entries (`_config.yml`, `_includes/`).

It needs no configuration for a GitHub Pages folder:

| Option                 | Default                                                                          |
| :--------------------- | :------------------------------------------------------------------------------- |
| `-o, --out <dir>`      | `_site`. A previous build there is replaced; anything else is refused            |
| `--url <url>`          | `https://<CNAME>/` when the folder has a `CNAME` file                            |
| `--base <path>`        | The path of `--url`, else `/` (`/<repo>/` for project sites)                     |
| `--title <text>`       | `title:` of `_config.yml`, else the first heading of the home page               |
| `--description <text>` | `description:` of `_config.yml`, else the home page's first paragraph            |
| `--repo <url>`         | From GitHub Actions or `git`: `https://github.com/<owner>/<repo>/blob/<branch>/` |

### GitHub Pages

Set **Settings > Pages > Source** to **GitHub Actions**, then add `.github/workflows/docs.yml`:

```yaml
name: Docs
on:
    push:
        branches: [main]
        paths: ["docs/**"]
    workflow_dispatch:
permissions:
    contents: read
    pages: write
    id-token: write
concurrency:
    group: pages
    cancel-in-progress: false
jobs:
    build:
        runs-on: ubuntu-latest
        steps:
            - uses: actions/checkout@v7
            - uses: actions/setup-node@v7
              with:
                  node-version: lts/*
            - run: npx --yes @fullstacked/docs@latest build docs --out _site
            - uses: actions/upload-pages-artifact@v5
              with:
                  path: _site
    deploy:
        needs: build
        runs-on: ubuntu-latest
        environment:
            name: github-pages
            url: ${{ steps.deployment.outputs.page_url }}
        steps:
            - id: deployment
              uses: actions/deploy-pages@v5
```

## Render docs in your app

```sh
npm install @fullstacked/docs react react-dom
```

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import { MarkdownPreview } from "@fullstacked/docs";
import "@fullstacked/docs/theme.css"; // design tokens and buttons, if your page has none
import "@fullstacked/docs/styles.css";

const root = document.createElement("div");
document.body.append(root);
createRoot(root).render(
    <MarkdownPreview source={"# Hello\n\n> [!TIP]\n> It works."} currentPath="README.md" />
);
```

`MarkdownPreview` props:

| Prop              | Type                        | Description                                                                                        |
| :---------------- | :-------------------------- | :------------------------------------------------------------------------------------------------- |
| `source`          | `string`                    | The Markdown                                                                                       |
| `currentPath`     | `string`                    | Repository path of the document: relative links and images resolve against its folder              |
| `loadImage`       | `(path) => Promise<string>` | URL of a repository image (for example an object URL of a file you read). Default: the path itself |
| `onOpenFile`      | `(path, anchor) => void`    | A link to another repository file. Default: the browser follows the link                           |
| `anchor`          | `string`                    | Heading to scroll to                                                                               |
| `submodules`      | `{ path, browseUrl }[]`     | Links into these paths are submodule links                                                         |
| `onOpenSubmodule` | `(submodule) => void`       | A submodule link. Default: opens `browseUrl` in a new tab                                          |
| `className`       | `string`                    | Added to the `.markdown-body` root                                                                 |

Mermaid and KaTeX are loaded with dynamic `import()` the first time a document needs them, so a bundler with code splitting keeps them out of your main chunk. Before the first render, `configureRenderer` sets:

```ts
import { configureRenderer } from "@fullstacked/docs";

configureRenderer({
    katexStylesheet: "/katex.css", // URL of katex/dist/katex.min.css, linked when a formula renders (default: none, your page includes it)
    mermaidTheme: "dark", // default
});
```

Without React, `renderMarkdownHtml(source, { currentPath, katex })` returns the prose HTML (not sanitized: sanitize it before you insert it), and `@fullstacked/docs/highlight` exports the syntax highlighter (`highlight`, `highlightHtml`, `languageForPath`, `languageForFence`).

## Develop

```sh
npm install
npm run build   # the CLI viewer (app/out), the site viewer (app/web), the Node.js entry points and docs build (dist/)
npm test
npm run check   # prettier and tsc
node bin/docs.js ./some/folder
node bin/docs.js build ./some/folder -o _site
```

Bundlers import the TypeScript sources (`src/`). Node.js imports `dist/`, built on `npm pack` / `npm publish`. `app/` is the viewer, shared by the CLI (`app/index.tsx`, files through `node:fs`) and built sites (`app/web.tsx`, pages pre-rendered by `site/`).

## License

[MIT](LICENSE)
