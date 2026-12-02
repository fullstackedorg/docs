/**
 * @fullstacked/docs - Highlighted token spans (`.tok-<kind>`) and the Copy button state.
 */

import React, { Fragment, useEffect, useRef, useState } from "react";
import type { Token } from "../highlight/highlight.ts";

/** Renders the tokens of `highlight()` as `<span class="tok-<kind>">` (plain text unwrapped). */
export function Tokens(props: { tokens: Token[] }) {
    return (
        <>
            {props.tokens.map((t, i) =>
                t.kind ? (
                    <span key={i} className={`tok-${t.kind}`}>
                        {t.text}
                    </span>
                ) : (
                    <Fragment key={i}>{t.text}</Fragment>
                )
            )}
        </>
    );
}

/** `[copied, copy]`: copies text to the clipboard, `copied` stays true for 1.5 s. */
export function useCopy(): [boolean, (text: string) => void] {
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
    const copy = (text: string): void => {
        void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1500);
        });
    };
    return [copied, copy];
}
