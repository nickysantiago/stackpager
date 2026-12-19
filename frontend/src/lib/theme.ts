export type Theme = "dark" | "light";

export const THEME_KEY = "stackpager.theme";

/**
 * Runs in the document head before the first paint, so a saved light theme
 * never flashes dark. Anything other than a saved "light" means dark.
 */
export const themeScript = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch{}`;
