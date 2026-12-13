(() => {
  const root = document.documentElement;

  const accents = document.querySelector(".accents");
  if (accents) {
    const sync = () => {
      const current = root.dataset.accent ?? "green";
      for (const button of accents.querySelectorAll("[data-accent]")) {
        button.setAttribute("aria-pressed", String(button.dataset.accent === current));
      }
    };
    sync();
    accents.addEventListener("click", (event) => {
      const button = event.target.closest("[data-accent]");
      if (!button) return;
      root.dataset.accent = button.dataset.accent;
      try {
        localStorage.setItem("accent", button.dataset.accent);
      } catch {
        /* private mode */
      }
      sync();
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

  const lightbox = document.getElementById("lightbox");
  if (lightbox && typeof lightbox.showModal === "function") {
    const shot = lightbox.querySelector("[data-lightbox-img]");
    const caption = lightbox.querySelector("[data-lightbox-caption]");
    const download = lightbox.querySelector("[data-lightbox-download]");
    const close = () => lightbox.open && lightbox.close();
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a.shot");
      if (!link) return;
      event.preventDefault();
      const full = link.getAttribute("href");
      shot.src = full;
      shot.alt = link.querySelector("img")?.alt ?? "";
      caption.textContent = link.dataset.caption ?? "";
      download.href = full;
      download.setAttribute("download", full.split("/").pop());
      lightbox.showModal();
    });
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) close();
    });
    lightbox.querySelector("[data-lightbox-close]").addEventListener("click", close);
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
