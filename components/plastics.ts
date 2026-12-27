import type { CSSProperties } from "react";
import type { SetId } from "@/lib/bricks/town";

/** The lit top and the shaded foot are mixed from the base unless a colour needs its own. */
type Plastic = { base: string; ink: string; top?: string; bottom?: string };
const PLASTICS = {
  white: { top: "#FFFFFF", base: "#EFEFEA", bottom: "#D2D2C9", ink: "#1A1A18" },
  yellow: { top: "#FFDB4D", base: "#F5C518", bottom: "#C99B04", ink: "#5C4A08" },
  green: { top: "#48E687", base: "#1DB954", bottom: "#0F8038", ink: "#06351b" },
  red: { top: "#FF7847", base: "#F24E1E", bottom: "#AE3106", ink: "#3D0F02" },
  azure: { base: "#58BCE8", ink: "#0B3247" },
  dark: { top: "#404046", base: "#1E1E21", bottom: "#0A0A0C", ink: "#FFFFFF" },
  coral: { base: "#FF8A75", ink: "#4A1208" },
  orange: { base: "#F7852F", ink: "#432004" },
  amber: { base: "#FAB433", ink: "#4B3103" },
  lime: { base: "#B4D63A", ink: "#2F3A04" },
  forest: { base: "#1F7A45", ink: "#FFFFFF" },
  teal: { base: "#0B7A6E", ink: "#FFFFFF" },
  navy: { base: "#1D3F78", ink: "#FFFFFF" },
  purple: { base: "#6B3FB0", ink: "#FFFFFF" },
  lavender: { base: "#BBA6EC", ink: "#2C1758" },
  magenta: { base: "#C4227A", ink: "#FFFFFF" },
  pink: { base: "#FBAFD0", ink: "#571436" },
  maroon: { base: "#B3261B", ink: "#FFFFFF" },
} satisfies Record<string, Plastic>;
export type BrickColor = keyof typeof PLASTICS;

/** A colour as the CSS variables every brick on the page is painted with. */
export const moulded = (color: BrickColor) => {
  const p: Plastic = PLASTICS[color];
  return { "--base": p.base, "--ink": p.ink, "--top": p.top ?? `color-mix(in oklab, ${p.base}, white 26%)`, "--bottom": p.bottom ?? `color-mix(in oklab, ${p.base}, black 30%)` } as CSSProperties;
};

/** Each place's colour, in the booklet, on the work page and anywhere else it is named. */
export const COLORS: Record<SetId, BrickColor> = {
  about: "white", career: "purple", drawly: "coral", mazebox: "lime", brandscope: "forest", greynote: "teal", airobosoc: "pink", braze: "navy",
  flowdeck: "magenta", studio: "azure", whop: "orange", ojami: "amber", nest: "yellow", tabetai: "maroon", quasar: "lavender", mailbox: "red",
};
