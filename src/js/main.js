(() => {
  "use strict";

  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ------------------------------------------------------------------------ *
   * Theme toggle (the initial theme is applied by the inline <head> script)
   * ------------------------------------------------------------------------ */
  const THEME_STORAGE_KEY = "theme";

  function initTheme() {
    const toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return;

    const currentTheme = () => {
      const value = root.getAttribute("data-theme");
      return value === "light" ? "light" : "dark";
    };

    const syncLabel = (theme) => {
      const label =
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
      toggle.setAttribute("aria-label", label);
      toggle.setAttribute("title", label);
    };

    syncLabel(currentTheme());

    toggle.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      syncLabel(next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch (error) {
        /* Storage can be unavailable (private mode); theme still switches. */
      }
    });
  }

  /* ------------------------------------------------------------------------ *
   * Mobile navigation drawer (focus management, Esc, backdrop click)
   * ------------------------------------------------------------------------ */
  function initNavigation() {
    const toggle = document.querySelector("[data-nav-toggle]");
    const drawer = document.querySelector("[data-drawer]");
    if (!toggle || !drawer) return;

    const focusableSelector =
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
    let lastFocused = null;

    const isOpen = () => drawer.classList.contains("is-open");

    const setOpen = (open, restoreFocus = true) => {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute(
        "aria-label",
        open ? "Close navigation menu" : "Open navigation menu"
      );
      drawer.classList.toggle("is-open", open);
      root.classList.toggle("nav-open", open);

      if (open) {
        drawer.removeAttribute("inert");
        lastFocused =
          document.activeElement && document.activeElement !== document.body
            ? document.activeElement
            : toggle;
        const first = drawer.querySelector(focusableSelector);
        if (first) first.focus();
      } else {
        drawer.setAttribute("inert", "");
        if (restoreFocus && lastFocused && typeof lastFocused.focus === "function") {
          lastFocused.focus();
        }
      }
    };

    toggle.addEventListener("click", () => setOpen(!isOpen()));

    drawer.addEventListener("click", (event) => {
      if (event.target.closest("[data-drawer-close]")) {
        setOpen(false);
        return;
      }
      if (event.target.closest('a[href^="#"]')) {
        setOpen(false);
        // Following an in-page link resets focus to <body> after the click
        // finishes, so restore it on the next tick without jumping the page.
        window.setTimeout(() => {
          if (lastFocused && typeof lastFocused.focus === "function") {
            lastFocused.focus({ preventScroll: true });
          }
        }, 0);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (!isOpen()) return;

      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        drawer.querySelectorAll(focusableSelector)
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------ *
   * Scroll spy — highlights the nav link of the section in view
   * ------------------------------------------------------------------------ */
  function initScrollSpy() {
    const links = Array.from(document.querySelectorAll(".nav__link[href^='#']"));
    if (!links.length || !("IntersectionObserver" in window)) return;

    const linkBySection = new Map();
    links.forEach((link) => {
      const id = link.getAttribute("href").slice(1);
      const section = document.getElementById(id);
      if (section) linkBySection.set(section, link);
    });
    if (!linkBySection.size) return;

    const setActive = (activeLink) => {
      links.forEach((link) => {
        const isActive = link === activeLink;
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(linkBySection.get(entry.target));
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 }
    );

    linkBySection.forEach((_link, section) => observer.observe(section));
  }

  /* ------------------------------------------------------------------------ *
   * Scroll reveal — progressive enhancement (content stays visible without JS)
   * ------------------------------------------------------------------------ */
  function initReveal() {
    const elements = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!elements.length) return;
    if (!("IntersectionObserver" in window) || reducedMotion.matches) return;

    elements.forEach((element) => element.classList.add("reveal"));

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    elements.forEach((element) => observer.observe(element));
  }

  /* ------------------------------------------------------------------------ *
   * Projects — Featured / Archive tabs
   * ------------------------------------------------------------------------ */
  function initProjectTabs() {
    const tablist = document.querySelector("[data-project-tabs]");
    if (!tablist) return;

    const tabs = Array.from(tablist.querySelectorAll("[role='tab']"));
    const hint = document.querySelector(".projects__hint");

    const activate = (tab, shouldFocus = true) => {
      tabs.forEach((item) => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
        item.classList.toggle("is-active", selected);
        const panel = document.getElementById(item.getAttribute("aria-controls"));
        if (panel) panel.hidden = !selected;
      });
      // The case-study hint only applies to the Featured collection.
      if (hint) hint.hidden = tab.id === "tab-archive";
      if (shouldFocus) tab.focus();
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab, false));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowRight") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        }
        if (nextIndex === null) return;
        event.preventDefault();
        activate(tabs[nextIndex]);
      });
    });
  }

  /* ------------------------------------------------------------------------ *
   * Project case-study modal
   * Content mirrors the resume; only verified links are listed.
   * ------------------------------------------------------------------------ */
  const EXTERNAL_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>';

  const PROJECTS = {
    structlab: {
      kicker: "Featured project · 01",
      title: "StructLab",
      image: "./img/works/struct-lab-preview.jpg",
      imageAlt: "StructLab logo — branching data structure diagram",
      summary:
        "An interactive learning platform for visualizing five data structures — arrays, stacks, queues, deques, and linked lists — through step-by-step operations and playback controls.",
      highlights: [
        "Visualizes arrays, stacks, queues, deques, and linked lists through step-by-step operations and playback controls.",
        "Modular TypeScript architecture separating data-structure logic, execution traces, and UI rendering.",
        "374 unit/component tests and 12 Playwright end-to-end tests.",
        "GitHub Actions quality gate covering linting, type checking, unit tests, formatting, and production builds.",
      ],
      tags: [
        "TypeScript",
        "Vitest",
        "React Testing Library",
        "Playwright",
        "GitHub Actions",
      ],
      links: [
        {
          label: "Live demo",
          href: "https://struct-lab-playground.vercel.app/",
        },
        {
          label: "GitHub",
          href: "https://github.com/akio-q/struct-lab",
        },
      ],
    },
    anisurf: {
      kicker: "Featured project · 02",
      title: "AniSurf",
      image: "./img/works/anime-app-preview.jpg",
      imageAlt: "AniSurf anime discovery application preview",
      summary:
        "A responsive anime discovery application built with React and Redux, with client-side caching, debounced API requests, and Firebase Authentication.",
      highlights: [
        "Built a responsive anime discovery application with React and Redux.",
        "Implemented client-side caching and debounced API requests to reduce redundant calls and handle rate limits.",
        "Integrated Firebase Authentication and implemented dynamic search and filtering across external REST APIs.",
      ],
      tags: ["React", "Redux", "Firebase Authentication", "REST APIs"],
      links: [
        {
          label: "Live demo",
          href: "https://anisurf.netlify.app/",
        },
      ],
    },
    "inventory-system": {
      kicker: "Featured project · 03",
      title: "Electronic Store Inventory System",
      image: null,
      imageAlt: "",
      summary:
        "An object-oriented C++ CLI inventory manager using encapsulation, custom class hierarchies, and file I/O for persistent data storage.",
      highlights: [
        "Object-oriented C++ command-line inventory manager.",
        "Encapsulation and custom class hierarchies to model inventory records.",
        "File I/O for persistent data storage.",
      ],
      tags: ["C++", "OOP", "CLI", "File I/O"],
      links: [],
    },
  };

  function initProjectModal() {
    const modal = document.getElementById("project-modal");
    if (!modal || typeof modal.showModal !== "function") return;

    const kicker = modal.querySelector("[data-modal-kicker]");
    const title = modal.querySelector("[data-modal-title]");
    const media = modal.querySelector("[data-modal-media]");
    const image = modal.querySelector("[data-modal-image]");
    const summary = modal.querySelector("[data-modal-summary]");
    const highlights = modal.querySelector("[data-modal-highlights]");
    const tags = modal.querySelector("[data-modal-tags]");
    const actions = modal.querySelector("[data-modal-actions]");
    const body = modal.querySelector(".modal__body");

    let trigger = null;

    const buildActionLink = (link) => {
      const anchor = document.createElement("a");
      anchor.className = "btn btn--small btn--ghost";
      anchor.href = link.href;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.textContent = link.label;
      anchor.insertAdjacentHTML("beforeend", EXTERNAL_ICON);
      return anchor;
    };

    const openModal = (key, opener) => {
      const project = PROJECTS[key];
      if (!project) return;
      trigger = opener;

      kicker.textContent = project.kicker;
      title.textContent = project.title;
      summary.textContent = project.summary;

      highlights.replaceChildren(
        ...project.highlights.map((text) => {
          const item = document.createElement("li");
          item.textContent = text;
          return item;
        })
      );

      tags.replaceChildren(
        ...project.tags.map((text) => {
          const item = document.createElement("li");
          item.className = "tag";
          item.textContent = text;
          return item;
        })
      );

      if (project.image) {
        image.src = project.image;
        image.alt = project.imageAlt;
        media.hidden = false;
      } else {
        image.removeAttribute("src");
        image.alt = "";
        media.hidden = true;
      }

      actions.replaceChildren(...project.links.map(buildActionLink));

      modal.showModal();
      root.classList.add("modal-open");
      if (body) body.scrollTop = 0;
    };

    const closeModal = () => {
      if (modal.open) modal.close();
    };

    // Keep keyboard focus inside the modal (first <-> last focusable element).
    const modalFocusableSelector =
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

    modal.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        modal.querySelectorAll(modalFocusableSelector)
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeInside = modal.contains(document.activeElement);

      if (event.shiftKey) {
        if (!activeInside || document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!activeInside || document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-modal-close]")) {
        closeModal();
      }
    });

    modal.addEventListener("close", () => {
      root.classList.remove("modal-open");
      if (trigger && typeof trigger.focus === "function") trigger.focus();
      trigger = null;
    });

    document.querySelectorAll("[data-project-open]").forEach((button) => {
      button.addEventListener("click", () => {
        openModal(button.getAttribute("data-project-open"), button);
      });
    });
  }

  /* ------------------------------------------------------------------------ *
   * Contact — copy email, toast feedback, and the existing form notice
   * ------------------------------------------------------------------------ */
  function initContact() {
    const toast = document.querySelector("[data-toast]");
    let toastTimer = null;

    const showToast = (message) => {
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add("is-visible");
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.classList.remove("is-visible");
      }, 2800);
    };

    const copyText = async (text) => {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (error) {
        copied = false;
      }
      helper.remove();
      return copied;
    };

    document.querySelectorAll("[data-copy-email]").forEach((button) => {
      button.addEventListener("click", async () => {
        const email = button.getAttribute("data-copy-email");
        if (!email) return;
        try {
          const copied = await copyText(email);
          showToast(
            copied ? `Email copied: ${email}` : `Email: ${email}`
          );
        } catch (error) {
          showToast(`Email: ${email}`);
        }
      });
    });

    const form = document.querySelector("[data-contact-form]");
    if (!form) return;
    const status = form.querySelector("[data-form-status]");

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (!status) return;
      status.textContent =
        "Thanks! This form isn’t connected to a server yet — and since I’m not yet eighteen, I can’t take responsibility for your details. Please email me at wolf.valentyn@gmail.com or message me on Telegram or Discord instead. Thanks for understanding!";
      status.classList.add("is-visible");
    });
  }

  /* ------------------------------------------------------------------------ *
   * Footer year
   * ------------------------------------------------------------------------ */
  function initYear() {
    const year = String(new Date().getFullYear());
    document.querySelectorAll("[data-year]").forEach((element) => {
      element.textContent = year;
    });
  }

  initTheme();
  initNavigation();
  initScrollSpy();
  initReveal();
  initProjectTabs();
  initProjectModal();
  initContact();
  initYear();
})();
