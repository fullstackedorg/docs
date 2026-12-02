/**
 * @fullstacked/docs - Mermaid diagram card of the Markdown viewer:
 * rendered asynchronously (Mermaid is a lazy chunk), inline zoom from 50% to 300%, Copy and
 * Expand into the fullscreen DiagramModal. A syntax error shows a diagnostic box instead.
 */

import React, { useEffect, useState } from "react";
import { clampZoom, INLINE_ZOOM } from "./diagram-fit.ts";
import { renderMermaid } from "../markdown/lazy-libs.ts";
import { useCopy } from "./tokens.tsx";
import { Icon } from "./icons.tsx";
import { DiagramModal } from "./diagram-modal.tsx";

type State = { svg: string } | { error: string } | null;

export function MermaidBlock(props: { code: string }) {
    const [state, setState] = useState<State>(null);
    const [zoom, setZoom] = useState(1);
    const [expanded, setExpanded] = useState(false);
    const [copied, copy] = useCopy();

    useEffect(() => {
        let live = true;
        setState(null);
        // Debounced so live Split editing does not re-render on every keystroke.
        const timer = setTimeout(() => {
            renderMermaid(props.code).then(
                (svg) => live && setState({ svg }),
                (err: unknown) =>
                    live && setState({ error: err instanceof Error ? err.message : String(err) })
            );
        }, 250);
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [props.code]);

    const step = (delta: number): void => setZoom((z) => clampZoom(z + delta, INLINE_ZOOM));
    const svg = state && "svg" in state ? state.svg : null;

    return (
        <div className="mermaid-box">
            <div className="mermaid-head">
                <span className="small muted">Mermaid diagram</span>
                <div className="row">
                    <div className="mermaid-zoom" role="group" aria-label="Zoom">
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => step(-INLINE_ZOOM.step)}
                            disabled={!svg || zoom <= INLINE_ZOOM.min}
                            aria-label="Zoom out"
                        >
                            -
                        </button>
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm mono"
                            onClick={() => setZoom(1)}
                            disabled={!svg}
                            title="Reset zoom"
                        >
                            {Math.round(zoom * 100)}%
                        </button>
                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => step(INLINE_ZOOM.step)}
                            disabled={!svg || zoom >= INLINE_ZOOM.max}
                            aria-label="Zoom in"
                        >
                            +
                        </button>
                    </div>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setExpanded(true)}
                        disabled={!svg}
                    >
                        Expand
                    </button>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => copy(props.code)}
                    >
                        <Icon name={copied ? "check" : "copy"} />
                        {copied ? "Copied!" : "Copy"}
                    </button>
                </div>
            </div>
            {state === null ? (
                <div className="mermaid-loading small muted">Rendering diagram</div>
            ) : null}
            {state && "error" in state ? (
                <div className="mermaid-error">
                    <strong>Mermaid syntax error</strong>
                    <pre>{state.error}</pre>
                </div>
            ) : null}
            {svg ? (
                <div className="mermaid-canvas">
                    <div
                        className="mermaid-svg"
                        style={{ zoom }}
                        dangerouslySetInnerHTML={{ __html: svg }}
                    />
                </div>
            ) : null}
            {expanded && svg ? <DiagramModal svg={svg} onClose={() => setExpanded(false)} /> : null}
        </div>
    );
}
