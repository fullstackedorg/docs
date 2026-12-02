/**
 * @fullstacked/docs - Inline SVG icons of the renderer (stroke="currentColor").
 */

import React from "react";

const PATHS = {
    refresh: [
        "M20 11a8 8 0 0 0-14.9-3.9L4 8",
        "M4 4v4h4",
        "M4 13a8 8 0 0 0 14.9 3.9L20 16",
        "M20 20v-4h-4",
    ],
    copy: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
    close: ["M6 6l12 12", "M18 6 6 18"],
    check: ["M5 12l5 5 9-10"],
    file: ["M14 3H6v18h12V7z", "M14 3v4h4"],
    folder: ["M3 6h6l2 2h10v11H3z"],
    chevron: ["M9 6l6 6-6 6"],
    menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
    monitor: ["M3 4h18v12H3z", "M8 20h8", "M12 16v4"],
    tablet: ["M6 3h12v18H6z", "M11 18h2"],
    phone: ["M8 3h8v18H8z", "M11 18h2"],
    sun: [
        "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
        "M12 2v2",
        "M12 20v2",
        "M4.9 4.9l1.4 1.4",
        "M17.7 17.7l1.4 1.4",
        "M2 12h2",
        "M20 12h2",
        "M4.9 19.1l1.4-1.4",
        "M17.7 6.3l1.4-1.4",
    ],
    moon: ["M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"],
    maximize: ["M4 9V4h5", "M20 9V4h-5", "M4 15v5h5", "M20 15v5h-5"],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName; size?: number; className?: string }) {
    const size = props.size ?? 14;
    return (
        <svg
            className={`icon ${props.className ?? ""}`}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            {PATHS[props.name].map((d, i) => (
                <path key={i} d={d} />
            ))}
        </svg>
    );
}
