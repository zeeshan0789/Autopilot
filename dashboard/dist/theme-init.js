// Sets the theme before the page paints, so there is no flash of the wrong colours.
// It is a separate file (not inline) so that a strict Content Security Policy can stay on.
(function () {
  try {
    var mode = localStorage.getItem("autopilot_theme") || "system";
    var dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
})();