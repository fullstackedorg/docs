/**
 * @fullstacked/docs viewer - Header, document tree and reading column. The page renders it
 * (viewer.tsx) and `docs build` renders it to static HTML around each pre-rendered document.
 */

import React, { type ReactNode } from "react";
import { Icon } from "../src/react/icons.tsx";
import type { DocFile } from "./docs.ts";
import { Sidebar } from "./sidebar.tsx";

export function Layout(props: {
    title: string;
    homeHref: string;
    path: string;
    files: DocFile[];
    hrefOf: (path: string) => string;
    onOpen?: (path: string) => void;
    /** Right side of the header (live status of the CLI). */
    status?: ReactNode;
    editUrl?: string | null;
    menu?: boolean;
    onMenu?: () => void;
    children: ReactNode;
}) {
    return (
        <div className={`docs-app ${props.menu ? "docs-menu-open" : ""}`}>
            <header className="docs-header">
                <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-icon docs-menu-btn"
                    aria-label="Documents"
                    aria-expanded={!!props.menu}
                    onClick={props.onMenu}
                >
                    <Icon name="menu" />
                </button>
                <a className="docs-title" href={props.homeHref}>
                    {props.title}
                </a>
                <span className="docs-path mono small muted">{props.path}</span>
                {props.editUrl ? (
                    <a
                        className="btn btn-ghost btn-sm"
                        href={props.editUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Edit
                    </a>
                ) : null}
                {props.status}
            </header>
            <Sidebar
                files={props.files}
                current={props.path}
                hrefOf={props.hrefOf}
                onOpen={props.onOpen}
            />
            <main className="docs-main">{props.children}</main>
        </div>
    );
}

export function NotFound() {
    return (
        <div className="markdown-body">
            <h1>Page not found</h1>
            <p>This page does not exist. Pick a document in the list.</p>
        </div>
    );
}
