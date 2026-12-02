/**
 * @fullstacked/docs - Fullscreen Mermaid diagram viewer: opens at
 * the fit-to-screen scale, pans with mouse drag, zooms with the wheel (around the pointer) and
 * with a two-finger pinch, and offers Fit and 1:1.
 */

import React, {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type PointerEvent,
    type RefObject,
} from "react";
import { calculateFitScale, parseSvgDimensions, zoomAt, type Size } from "./diagram-fit.ts";
import { Icon } from "./icons.tsx";

const FOCUSABLE =
    'button:not([disabled]), [href], input:not([disabled]), select, textarea, iframe, [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard behavior of the fullscreen viewers (Mermaid diagrams and UI snippets): Escape closes,
 * focus moves to the `[data-autofocus]` control on open, Tab stays inside the dialog (also when
 * leaving a sandboxed iframe) and focus returns to `returnTo` (default: the opener) on close.
 */
export function useFullscreenDialog(
    dialog: RefObject<HTMLElement | null>,
    open: boolean,
    onClose: () => void,
    returnTo?: RefObject<HTMLElement | null>
): void {
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const el = dialog.current;
        if (!open || !el) return;
        const opener = document.activeElement as HTMLElement | null;
        const focusables = (): HTMLElement[] =>
            [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((f) => f.offsetParent);
        (el.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0] ?? el).focus();
        let last: Element | null = document.activeElement;
        const onKey = (e: KeyboardEvent): void => {
            if (e.key === "Escape") close.current();
        };
        const onFocusIn = (e: FocusEvent): void => {
            if (el.contains(e.target as Node)) {
                last = e.target as Element;
                return;
            }
            // Focus left the dialog: wrap around from whichever end it left by.
            const all = focusables();
            const target = last === all[0] ? all[all.length - 1] : all[0];
            (target ?? el).focus();
        };
        window.addEventListener("keydown", onKey);
        document.addEventListener("focusin", onFocusIn);
        return () => {
            window.removeEventListener("keydown", onKey);
            document.removeEventListener("focusin", onFocusIn);
            const back = returnTo?.current ?? opener;
            if (back?.isConnected) back.focus();
        };
    }, [open, dialog, returnTo]);
}

interface View {
    scale: number;
    x: number;
    y: number;
}

/** Centers `natural` at `scale` inside `viewport`. */
function centered(natural: Size, viewport: Size, scale: number): View {
    return {
        scale,
        x: (viewport.width - natural.width * scale) / 2,
        y: (viewport.height - natural.height * scale) / 2,
    };
}

export function DiagramModal(props: { svg: string; title?: string; onClose: () => void }) {
    const dialog = useRef<HTMLDivElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const natural = parseSvgDimensions(props.svg) ?? { width: 800, height: 600 };
    const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
    const pointers = useRef(new Map<number, { x: number; y: number }>());
    const pinch = useRef<{ distance: number; view: View } | null>(null);

    const viewport = (): Size => {
        const r = stage.current?.getBoundingClientRect();
        return { width: r?.width ?? window.innerWidth, height: r?.height ?? window.innerHeight };
    };
    const fit = (): void =>
        setView(centered(natural, viewport(), calculateFitScale(natural, viewport())));
    const actual = (): void => setView(centered(natural, viewport(), 1));

    useLayoutEffect(fit, [props.svg]);
    useFullscreenDialog(dialog, true, props.onClose);
    useEffect(() => {
        const el = stage.current;
        if (!el) return;
        // Non-passive so the page does not scroll while zooming.
        const onWheel = (e: WheelEvent): void => {
            e.preventDefault();
            const r = el.getBoundingClientRect();
            const point = { x: e.clientX - r.left, y: e.clientY - r.top };
            setView((v) => zoomAt(v, v.scale * Math.exp(-e.deltaY * 0.0015), point));
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, []);

    const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const pts = [...pointers.current.values()];
        if (pts.length === 2) {
            pinch.current = {
                distance: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y),
                view,
            };
        }
    };
    const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const pts = [...pointers.current.values()];
        if (pts.length === 2 && pinch.current) {
            const r = e.currentTarget.getBoundingClientRect();
            const d = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
            const mid = {
                x: (pts[0]!.x + pts[1]!.x) / 2 - r.left,
                y: (pts[0]!.y + pts[1]!.y) / 2 - r.top,
            };
            const start = pinch.current;
            setView(zoomAt(start.view, (start.view.scale * d) / start.distance, mid));
        } else if (pts.length === 1) {
            setView((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
        }
    };
    const onPointerUp = (e: PointerEvent<HTMLDivElement>): void => {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size < 2) pinch.current = null;
    };

    return (
        <div
            ref={dialog}
            className="diagram-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Diagram"
            tabIndex={-1}
        >
            <div className="diagram-modal-bar">
                <span className="small muted">{props.title ?? "Diagram"}</span>
                <div className="row">
                    <span className="small mono muted">{Math.round(view.scale * 100)}%</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={fit}>
                        Fit
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={actual}>
                        1:1
                    </button>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={props.onClose}
                        aria-label="Close diagram"
                        data-autofocus
                    >
                        <Icon name="close" />
                    </button>
                </div>
            </div>
            <div
                ref={stage}
                className="diagram-modal-stage"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                <div
                    className="diagram-modal-canvas"
                    style={{
                        width: natural.width,
                        height: natural.height,
                        transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                    }}
                    dangerouslySetInnerHTML={{ __html: props.svg }}
                />
            </div>
        </div>
    );
}
