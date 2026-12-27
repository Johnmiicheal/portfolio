/** The developer's own machine, or anywhere with `?dev` in the address. Nobody else ever gets the panel, or downloads it. */
export const local = () => ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) || new URLSearchParams(location.search).has("dev");

/** Keys pressed while something in the developer panel has the focus belong to the panel. */
export const panelHas = (target: EventTarget | null) => target instanceof Element && !!target.closest("[data-dev]");
