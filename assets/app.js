(() => {
  const root = document.documentElement;
  const themeButton = document.getElementById("theme-toggle");

  if (themeButton) {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = () => {
      try {
        return localStorage.getItem("theme");
      } catch {
        return null;
      }
    };
    const label = () => {
      const dark = root.dataset.theme === "dark";
      themeButton.setAttribute("aria-label", dark ? themeButton.dataset.labelLight : themeButton.dataset.labelDark);
    };

    label();

    themeButton.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("theme", next);
      } catch {
        /* private mode */
      }
      label();
    });

    media.addEventListener("change", (event) => {
      if (stored()) return;
      root.dataset.theme = event.matches ? "dark" : "light";
      label();
    });
  }

  const copyButton = document.getElementById("copy-email");
  if (copyButton) {
    const originalLabel = copyButton.getAttribute("aria-label");
    copyButton.addEventListener("click", async () => {
      const email = copyButton.dataset.email;
      try {
        await navigator.clipboard.writeText(email);
      } catch {
        const field = document.createElement("textarea");
        field.value = email;
        field.setAttribute("readonly", "");
        field.style.cssText = "position:fixed;opacity:0";
        document.body.append(field);
        field.select();
        document.execCommand("copy");
        field.remove();
      }
      copyButton.classList.add("done");
      copyButton.setAttribute("aria-label", copyButton.dataset.copied);
      window.setTimeout(() => {
        copyButton.classList.remove("done");
        copyButton.setAttribute("aria-label", originalLabel);
      }, 1600);
    });
  }

  const bar = document.querySelector(".ticker-bar");
  const tickerButton = document.getElementById("ticker-toggle");
  if (bar && tickerButton) {
    tickerButton.addEventListener("click", () => {
      const paused = bar.classList.toggle("paused");
      tickerButton.setAttribute("aria-pressed", String(paused));
      tickerButton.setAttribute("aria-label", paused ? tickerButton.dataset.play : tickerButton.dataset.pause);
    });
  }

  const filterBar = document.querySelector("[data-filters]");
  if (filterBar) {
    const status = document.getElementById("filter-status");
    const cards = [...document.querySelectorAll(".grid .card")];
    const apply = (value) => {
      let shown = 0;
      for (const card of cards) {
        const match = value === "*" || (card.dataset.tags ?? "").split(" ").includes(value);
        card.hidden = !match;
        if (match) shown += 1;
      }
      for (const button of filterBar.querySelectorAll(".filter")) {
        button.setAttribute("aria-pressed", String(button.dataset.filter === value));
      }
      if (status) {
        status.textContent = filterBar.dataset.status.replace("{shown}", shown).replace("{total}", cards.length);
      }
    };
    filterBar.addEventListener("click", (event) => {
      const button = event.target.closest(".filter");
      if (button) apply(button.dataset.filter);
    });
  }

  if (window.matchMedia("(hover: hover)").matches) {
    for (const card of document.querySelectorAll(".card")) {
      card.addEventListener("pointermove", (event) => {
        const box = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${event.clientX - box.left}px`);
        card.style.setProperty("--my", `${event.clientY - box.top}px`);
      });
    }
  }

  const reveals = document.querySelectorAll(".reveal");
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const item of reveals) observer.observe(item);
  } else {
    for (const item of reveals) item.classList.add("in");
  }
})();
