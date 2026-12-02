/**
 * @fullstacked/docs - Geometry of the Mermaid diagram viewers: natural SVG size, the
 * fit-to-screen scale of the fullscreen DiagramModal and zoom clamping.
 */

export interface Size {
    width: number;
    height: number;
}

/** Inline card zoom: 50% to 300% in 25% steps. */
export const INLINE_ZOOM = { min: 0.5, max: 3, step: 0.25 } as const;
/** Fullscreen modal zoom bounds. */
export const MODAL_ZOOM = { min: 0.1, max: 8 } as const;

export function clampZoom(value: number, bounds: { min: number; max: number }): number {
    return Math.min(bounds.max, Math.max(bounds.min, Math.round(value * 100) / 100));
}

/** Natural size of an SVG string from its viewBox, else its width / height attributes. */
export function parseSvgDimensions(svg: string): Size | null {
    const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
    const box = /\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(
        tag
    );
    if (box) {
        const width = Number(box[1]);
        const height = Number(box[2]);
        if (width > 0 && height > 0) return { width, height };
    }
    const w = /\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag);
    const h = /\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag);
    if (w && h && Number(w[1]) > 0 && Number(h[1]) > 0) {
        return { width: Number(w[1]), height: Number(h[1]) };
    }
    return null;
}

/** The scale fitting `natural` inside `viewport` minus `padding` on each side (never above 2x). */
export function calculateFitScale(natural: Size, viewport: Size, padding = 32): number {
    const w = Math.max(1, viewport.width - padding * 2);
    const h = Math.max(1, viewport.height - padding * 2);
    const scale = Math.min(w / natural.width, h / natural.height, 2);
    return clampZoom(scale, MODAL_ZOOM);
}

/** Zooms around a screen point so the content under it stays put. */
export function zoomAt(
    view: { scale: number; x: number; y: number },
    nextScale: number,
    point: { x: number; y: number }
): { scale: number; x: number; y: number } {
    const scale = clampZoom(nextScale, MODAL_ZOOM);
    const ratio = scale / view.scale;
    return {
        scale,
        x: point.x - (point.x - view.x) * ratio,
        y: point.y - (point.y - view.y) * ratio,
    };
}
