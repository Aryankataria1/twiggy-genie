export const THEME_KEY = "twiggy-theme";

/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Tiny and dependency-free; mirrors applyTheme() in components/ui/Theme.tsx.
 */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_KEY}")||"system";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;
