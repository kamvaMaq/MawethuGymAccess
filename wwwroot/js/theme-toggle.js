(() => {
    const themeKey = "mawethu-theme";
    const root = document.documentElement;
    document.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest("[data-theme-toggle]");
        if (!button) return;

        const nextTheme = root.dataset.theme === "light" ? "dark" : "light";
        root.dataset.theme = nextTheme;
        localStorage.setItem(themeKey, nextTheme);
    });
})();
