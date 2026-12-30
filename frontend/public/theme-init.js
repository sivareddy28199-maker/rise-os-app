(function () {
  try {
    var t = localStorage.getItem("rise_theme_v3");
    var isDark =
      t === "dark"
        ? true
        : t === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : false;
    var root = document.documentElement;
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    root.style.backgroundColor = isDark ? "#171614" : "#f5f1e8";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#171614" : "#f5f1e8");
  } catch (e) {
    document.documentElement.classList.remove("dark");
  }
})();
