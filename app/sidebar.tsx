/**
 * @fullstacked/docs viewer - The documents as a collapsible tree of links (real links: a new
 * tab works, and a built site's pages are navigable before their script runs).
 */

import React, { useMemo, useState, type MouseEvent } from "react";
import { Icon } from "../src/react/icons.tsx";
import type { DocFile } from "./docs.ts";

interface Folder {
    name: string;
    path: string;
    folders: Folder[];
    files: DocFile[];
}

function buildTree(files: DocFile[]): Folder {
    const root: Folder = { name: "", path: "", folders: [], files: [] };
    for (const f of files) {
        const parts = f.path.split("/");
        let node = root;
        for (const part of parts.slice(0, -1)) {
            const path = node.path ? `${node.path}/${part}` : part;
            let next = node.folders.find((d) => d.name === part);
            if (!next) node.folders.push((next = { name: part, path, folders: [], files: [] }));
            node = next;
        }
        node.files.push(f);
    }
    return root;
}

interface TreeProps {
    current: string;
    collapsed: Set<string>;
    onToggle: (path: string) => void;
    hrefOf: (path: string) => string;
    onOpen?: (path: string) => void;
}

function FileLink(props: TreeProps & { file: DocFile }) {
    const { file } = props;
    const onClick = (e: MouseEvent): void => {
        if (!props.onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        props.onOpen(file.path);
    };
    return (
        <a
            className="docs-tree-item"
            href={props.hrefOf(file.path)}
            aria-current={file.path === props.current ? "page" : undefined}
            onClick={onClick}
            title={file.path}
        >
            <Icon name="file" />
            <span>{file.title || file.path.split("/").pop()}</span>
        </a>
    );
}

function FolderNode(props: TreeProps & { folder: Folder }) {
    const { folder, collapsed } = props;
    // The folder's index document leads its files (see comparePaths).
    return (
        <ul className="docs-tree">
            {folder.files.map((f) => (
                <li key={f.path}>
                    <FileLink {...props} file={f} />
                </li>
            ))}
            {folder.folders.map((d) => {
                const open = !collapsed.has(d.path);
                return (
                    <li key={d.path}>
                        <button
                            type="button"
                            className="docs-tree-item docs-tree-folder"
                            aria-expanded={open}
                            onClick={() => props.onToggle(d.path)}
                        >
                            <Icon name="chevron" className={open ? "docs-chevron-open" : ""} />
                            <span>{d.name}</span>
                        </button>
                        {open ? <FolderNode {...props} folder={d} /> : null}
                    </li>
                );
            })}
        </ul>
    );
}

export function Sidebar(props: {
    files: DocFile[];
    current: string;
    hrefOf: (path: string) => string;
    onOpen?: (path: string) => void;
}) {
    const [filter, setFilter] = useState("");
    const [collapsed, setCollapsed] = useState(() => new Set<string>());
    const shown = useMemo(() => {
        const q = filter.trim().toLowerCase();
        if (!q) return props.files;
        return props.files.filter(
            (f) => f.path.toLowerCase().includes(q) || f.title?.toLowerCase().includes(q)
        );
    }, [props.files, filter]);
    const tree = useMemo(() => buildTree(shown), [shown]);
    const toggle = (path: string): void =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (!next.delete(path)) next.add(path);
            return next;
        });
    return (
        <nav className="docs-sidebar" aria-label="Documents">
            <input
                className="docs-filter"
                type="search"
                placeholder={`Filter ${props.files.length} documents`}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Filter documents"
            />
            {shown.length ? (
                <FolderNode
                    folder={tree}
                    current={props.current}
                    collapsed={filter ? new Set() : collapsed}
                    onToggle={toggle}
                    hrefOf={props.hrefOf}
                    onOpen={props.onOpen}
                />
            ) : (
                <p className="docs-empty small dim">No Markdown files</p>
            )}
        </nav>
    );
}
