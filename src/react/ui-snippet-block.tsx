/**
 * @fullstacked/docs - Live HTML/CSS/JS snippet of the Markdown viewer * §1.B.3). Runs in `<iframe sandbox="allow-scripts allow-modals" srcDoc>` (opaque origin, no
 * network through its CSP); the frame reports its height, uncaught errors and Escape by
 * postMessage. Expand turns the card itself into the fullscreen viewer of Mermaid diagrams
 * (same `.diagram-modal` styling and keyboard behavior), so the running frame is kept as is.
 */

import React, { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { highlight } from "../highlight/highlight.ts";
import {
    extractSnippetParts,
    generateSnippetHtml,
    snippetHeight,
    type SnippetTheme,
} from "../markdown/snippet.ts";
import { Tokens, useCopy } from "./tokens.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { useFullscreenDialog } from "./diagram-modal.tsx";

type Mode = "preview" | "split" | "code";
type Tab = "all" | "html" | "css" | "js";
const WIDTHS = [
    { id: "100%", label: "Full width", icon: "monitor" },
    { id: "768px", label: "Tablet (768px)", icon: "tablet" },
    { id: "375px", label: "Phone (375px)", icon: "phone" },
] as const;

/** A segmented control; options with an icon render icon-only, labelled by tooltip. */
function Toggle<T extends string>(props: {
    value: T;
    options: ReadonlyArray<{ id: T; label: string; icon?: IconName }>;
    onChange: (v: T) => void;
    label: string;
    className?: string;
}) {
    return (
        <div
            className={`ui-snippet-toggle ${props.className ?? ""}`}
            role="radiogroup"
            aria-label={props.label}
        >
            {props.options.map((o) => (
                <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={props.value === o.id}
                    aria-label={o.icon ? o.label : undefined}
                    title={o.icon ? o.label : undefined}
                    className={`btn btn-sm ${o.icon ? "btn-icon " : ""}${props.value === o.id ? "btn-secondary" : "btn-ghost"}`}
                    onClick={() => props.onChange(o.id)}
                >
                    {o.icon ? <Icon name={o.icon} /> : o.label}
                </button>
            ))}
        </div>
    );
}

/** An icon-only toolbar button; its label is the tooltip and the accessible name. */
function IconButton(props: {
    icon: IconName;
    label: string;
    onClick: () => void;
    pressed?: boolean;
    autoFocus?: boolean;
    buttonRef?: Ref<HTMLButtonElement>;
}) {
    return (
        <button
            ref={props.buttonRef}
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            aria-label={props.label}
            aria-pressed={props.pressed}
            title={props.label}
            onClick={props.onClick}
            data-autofocus={props.autoFocus || undefined}
        >
            <Icon name={props.icon} />
        </button>
    );
}

function SnippetCode(props: {
    raw: string;
    tab: Tab;
    parts: ReturnType<typeof extractSnippetParts>;
}) {
    const { parts, tab } = props;
    const code =
        tab === "all"
            ? props.raw
            : tab === "html"
              ? parts.html
              : tab === "css"
                ? parts.css
                : parts.js;
    const lang = tab === "css" ? "css" : tab === "js" ? "javascript" : "html";
    const tokens = useMemo(() => highlight(code, lang), [code, lang]);
    return (
        <pre className="code-pre ui-snippet-code">
            <code>{code ? <Tokens tokens={tokens} /> : <span className="dim">(empty)</span>}</code>
        </pre>
    );
}

export function UISnippetBlock(props: { raw: string; title?: string }) {
    const id = useId();
    const frame = useRef<HTMLIFrameElement>(null);
    const box = useRef<HTMLDivElement>(null);
    const expand = useRef<HTMLButtonElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [theme, setTheme] = useState<SnippetTheme>("dark");
    const [width, setWidth] = useState<(typeof WIDTHS)[number]["id"]>("100%");
    const [mode, setMode] = useState<Mode>("preview");
    const [tab, setTab] = useState<Tab>("all");
    const [height, setHeight] = useState(160);
    const [error, setError] = useState<string | null>(null);
    const [reloads, setReloads] = useState(0);
    const [copied, copy] = useCopy();
    const parts = useMemo(() => extractSnippetParts(props.raw), [props.raw]);
    const doc = useMemo(() => generateSnippetHtml({ ...parts, theme, id }), [parts, theme, id]);

    useEffect(() => {
        const onMessage = (e: MessageEvent): void => {
            if (e.source !== frame.current?.contentWindow) return;
            const data = e.data as {
                type?: string;
                id?: string;
                height?: unknown;
                error?: unknown;
            };
            if (!data || data.id !== id) return;
            if (data.type === "ui-snippet-resize") {
                const h = snippetHeight(data.height);
                if (h) setHeight(h);
            } else if (data.type === "ui-snippet-error") setError(String(data.error));
            else if (data.type === "ui-snippet-escape") setExpanded(false);
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [id]);
    useEffect(() => setError(null), [doc, reloads]);
    useFullscreenDialog(box, expanded, () => setExpanded(false), expand);

    const preview = (
        <div className="ui-snippet-stage">
            <iframe
                key={reloads}
                ref={frame}
                title={props.title || "UI snippet"}
                sandbox="allow-scripts allow-modals"
                srcDoc={doc}
                style={{ width, height, maxWidth: "100%" }}
            />
        </div>
    );
    return (
        <div
            ref={box}
            className={expanded ? "ui-snippet-box diagram-modal" : "ui-snippet-box"}
            role={expanded ? "dialog" : undefined}
            aria-modal={expanded || undefined}
            aria-label={expanded ? props.title || "UI snippet" : undefined}
            tabIndex={expanded ? -1 : undefined}
        >
            <div className={expanded ? "ui-snippet-bar diagram-modal-bar" : "ui-snippet-bar"}>
                <span className="ui-snippet-title" title={props.title || "UI snippet"}>
                    {props.title || "UI snippet"}
                </span>
                <div className="ui-snippet-tools">
                    <Toggle
                        label="View"
                        value={mode}
                        onChange={setMode}
                        options={[
                            { id: "preview", label: "Preview" },
                            { id: "split", label: "Split" },
                            { id: "code", label: "Code" },
                        ]}
                    />
                    {mode !== "code" ? (
                        <div className="ui-snippet-group">
                            <Toggle
                                label="Viewport width"
                                className="ui-snippet-viewport"
                                value={width}
                                onChange={setWidth}
                                options={WIDTHS}
                            />
                            <IconButton
                                icon={theme === "dark" ? "moon" : "sun"}
                                label={
                                    theme === "dark"
                                        ? "Dark canvas (switch to light)"
                                        : "Light canvas (switch to dark)"
                                }
                                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                            />
                            <IconButton
                                icon="refresh"
                                label="Reload preview"
                                onClick={() => setReloads((n) => n + 1)}
                            />
                        </div>
                    ) : null}
                    <div className="ui-snippet-group">
                        <IconButton
                            icon={copied ? "check" : "copy"}
                            label={copied ? "Copied!" : "Copy source"}
                            onClick={() => copy(props.raw)}
                        />
                        {expanded ? (
                            <IconButton
                                icon="close"
                                label="Close preview"
                                onClick={() => setExpanded(false)}
                                autoFocus
                            />
                        ) : (
                            <IconButton
                                buttonRef={expand}
                                icon="maximize"
                                label="Expand to fullscreen"
                                onClick={() => setExpanded(true)}
                            />
                        )}
                    </div>
                </div>
            </div>
            {error ? (
                <div className="ui-snippet-error">
                    <span>{error}</span>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setReloads((n) => n + 1)}
                    >
                        Reload
                    </button>
                </div>
            ) : null}
            <div className={`ui-snippet-body ${mode}`}>
                {mode !== "code" ? preview : null}
                {mode !== "preview" ? (
                    <div className="ui-snippet-inspector">
                        <Toggle
                            label="Code part"
                            value={tab}
                            onChange={setTab}
                            options={[
                                { id: "all", label: "All" },
                                { id: "html", label: "HTML" },
                                { id: "css", label: "CSS" },
                                { id: "js", label: "JS" },
                            ]}
                        />
                        <SnippetCode raw={props.raw} tab={tab} parts={parts} />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
