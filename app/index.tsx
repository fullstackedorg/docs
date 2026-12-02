/**
 * @fullstacked/docs viewer - FullStacked project opened by the `docs` CLI (bin/docs.js): the
 * folder to browse is linked at /docs of its context, DOCS_TITLE and DOCS_FILE come from the
 * CLI through the context's environment.
 */

import React from "react";
import { createRoot } from "react-dom/client";
import { configureRenderer } from "../src/markdown/lazy-libs.ts";
import { fsSource } from "./fs-source.ts";
import { hashRouter } from "./router.ts";
import { Viewer } from "./viewer.tsx";
import "../src/theme.css";
import "../src/styles.css";
import "./app.css";

// KaTeX styles and fonts, copied next to the bundle by scripts/build.ts.
configureRenderer({ katexStylesheet: "/katex/katex.min.css" });

const root = document.createElement("div");
root.id = "root";
document.body.append(root);
createRoot(root).render(
    <Viewer
        title={process.env.DOCS_TITLE || "Docs"}
        homeHref="#"
        source={fsSource}
        router={hashRouter()}
        initial={process.env.DOCS_FILE || ""}
    />
);
