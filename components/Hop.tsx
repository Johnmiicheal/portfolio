import { Children, cloneElement, type CSSProperties, isValidElement, type ReactElement, type ReactNode } from "react";
import styles from "./Hop.module.css";

/** The colours from the box, one brick to a word. */
const BRICKS = ["#e3000b", "#f2701d", "#fbcb1c", "#a9cf2b", "#2f9e44", "#45b4e0", "#1460c4", "#d92b86", "#6b3fb0"];

/**
 * When the next word goes down, and how long after it the one after goes, in milliseconds. One for each section lets the
 * sections build side by side, each from its first word to its last.
 */
export type Hops = { at: number; step: number };
export const hops = (start: number, step: number): Hops => ({ at: start, step });

function words(text: string, count: Hops): ReactNode[] {
  return text.split(/(\s+)/).map((word, i) => {
    if (!word.trim()) return word;
    const at = Math.round(count.at);
    count.at += count.step;
    const style = { "--d": `${at}ms`, "--c": BRICKS[(Math.round(at / Math.max(1, count.step)) * 5) % BRICKS.length] } as CSSProperties;
    return <span key={i} className={styles.word} data-word="" style={style}>{word}</span>;
  });
}

/**
 * Words that are bricks first. Each word snaps down as a Lego brick its own size, studs and all, sits for a beat, then pops
 * like a bubble, and the word is there in its place. It is all in the stylesheet, so there is nothing to run, and with
 * less motion asked for it is just the words. Every element on the way gets `--d`, when its first word goes down, so an
 * underline can come with its words. It is a plain call, not a component, so the words are counted in the order they are written.
 */
export function hop(count: Hops, node: ReactNode): ReactNode {
  if (typeof node === "string") return words(node, count);
  if (typeof node === "number") return words(String(node), count);
  if (Array.isArray(node)) return node.map((child, i) => <span key={i} className={styles.part}>{hop(count, child)}</span>);
  if (isValidElement<{ children?: ReactNode; style?: CSSProperties }>(node)) {
    const style = { ...node.props.style, "--d": `${Math.round(count.at)}ms` } as CSSProperties;
    const element = node as ReactElement<{ style?: CSSProperties }>;
    if (node.props.children === undefined) return cloneElement(element, { style });
    return cloneElement(element, { style }, Children.map(node.props.children, (child) => hop(count, child)));
  }
  return node;
}
