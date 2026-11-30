import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const KEY = "autopilot_theme";
const ThemeContext = createContext({ mode: "system", dark: false, setMode: () => {}, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

const systemPrefersDark = () => Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);

function readMode() {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(readMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!query) return undefined;
    const onChange = (event) => setSystemDark(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const dark = mode === "dark" || (mode === "system" && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const setMode = useCallback((next) => {
    try {
      if (next === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      /* storage can be blocked: the choice then lasts until the page is closed */
    }
    setModeState(next);
  }, []);

  const toggle = useCallback(() => setMode(dark ? "light" : "dark"), [dark, setMode]);
  const value = useMemo(() => ({ mode, dark, setMode, toggle }), [mode, dark, setMode, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}