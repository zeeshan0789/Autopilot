const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const scale = (name) => Object.fromEntries(STEPS.map((step) => [step, `rgb(var(--${name}-${step}) / <alpha-value>)`]));

// The whole look comes from CSS variables (src/index.css), so one place changes every colour and the dark theme.
// "slate" is the warm paper grey scale, "indigo" is the accent (a deep teal), "white" is the card colour.
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        white: "rgb(var(--card) / <alpha-value>)",
        slate: scale("slate"),
        indigo: scale("accent"),
        "on-accent": "rgb(var(--on-accent) / <alpha-value>)",
        code: "rgb(var(--code-bg) / <alpha-value>)",
        "code-text": "rgb(var(--code-text) / <alpha-value>)",
      },
      fontFamily: {
        sans: ['"Inter Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ['"Fraunces Variable"', "Georgia", "serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgb(var(--shadow) / 0.06), 0 6px 20px rgb(var(--shadow) / 0.06)",
      },
    },
  },
  plugins: [],
};