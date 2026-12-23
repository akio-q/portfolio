(() => {
  "use strict";

  const root = document.documentElement;

  /* ------------------------------------------------------------------------ *
   * Theme toggle (the initial theme is applied by the inline <head> script)
   * ------------------------------------------------------------------------ */
  const THEME_STORAGE_KEY = "theme";
  const THEME_COLORS = { light: "#f1f2ec", dark: "#171a16" };

  function initTheme() {
    const toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return;

    const currentTheme = () => {
      const value = root.getAttribute("data-theme");
      if (value === "light" || value === "dark") return value;
      return window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    };

    const syncThemeColor = (theme) => {
      const metas = Array.from(
        document.querySelectorAll('meta[name="theme-color"]'),
      );
      if (!metas.length) return;
      const [active, ...rest] = metas;
      active.removeAttribute("media");
      active.setAttribute("content", THEME_COLORS[theme]);
      rest.forEach((meta) => meta.remove());
    };

    const syncTheme = (theme) => {
      const label =
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
      toggle.setAttribute("aria-label", label);
      toggle.setAttribute("title", label);
      syncThemeColor(theme);
    };

    syncTheme(currentTheme());

    toggle.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      syncTheme(next);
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
      'a[href], button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';
    let lastFocused = null;

    const isOpen = () => drawer.classList.contains("is-open");

    const setOpen = (open, restoreFocus = true) => {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute(
        "aria-label",
        open ? "Close navigation menu" : "Open navigation menu",
      );
      drawer.classList.toggle("is-open", open);
      root.classList.toggle("nav-open", open);

      if (open) {
        drawer.removeAttribute("inert");
        // The header toggle is the only opener, so focus returns there on
        // close even on browsers that do not focus tapped buttons.
        lastFocused = toggle;
        const first = drawer.querySelector(focusableSelector);
        if (first) first.focus();
      } else {
        drawer.setAttribute("inert", "");
        if (
          restoreFocus &&
          lastFocused &&
          typeof lastFocused.focus === "function"
        ) {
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
        drawer.querySelectorAll(focusableSelector),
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
    const links = Array.from(
      document.querySelectorAll(".nav__link[href^='#']"),
    );
    if (!links.length || !("IntersectionObserver" in window)) return;

    const linkBySection = new Map();
    links.forEach((link) => {
      const id = link.getAttribute("href").slice(1);
      const section = document.getElementById(id);
      if (section) linkBySection.set(section, link);
    });
    if (!linkBySection.size) return;

    const activeSections = new Set();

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
          if (entry.isIntersecting) {
            activeSections.add(entry.target);
          } else {
            activeSections.delete(entry.target);
          }
        });

        const current = Array.from(linkBySection.keys()).find((section) =>
          activeSections.has(section),
        );
        setActive(current ? linkBySection.get(current) : null);
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 },
    );

    linkBySection.forEach((_link, section) => observer.observe(section));
  }

  /* ------------------------------------------------------------------------ *
   * Projects — scroll-snap slider, drag, grid toggle, and position readout
   * ------------------------------------------------------------------------ */
  function initProjects() {
    const section = document.querySelector("[data-projects]");
    if (!section) return;

    const track = section.querySelector("[data-projects-track]");
    const cards = Array.from(section.querySelectorAll("[data-project]"));
    if (!track || !cards.length) return;

    const prevBtn = section.querySelector("[data-projects-prev]");
    const nextBtn = section.querySelector("[data-projects-next]");
    const progressFill = section.querySelector("[data-projects-progress]");
    const positionEl = section.querySelector("[data-projects-position]");
    const toggleBtn = section.querySelector("[data-projects-view-toggle]");
    const statusEl = section.querySelector("[data-projects-status]");

    const motionQuery =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)");
    const prefersReduced = () => !!(motionQuery && motionQuery.matches);

    const total = cards.length;
    document.querySelectorAll("[data-projects-total]").forEach((element) => {
      element.textContent = String(total);
    });

    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
    const isGrid = () => section.classList.contains("is-grid");
    const getMaxScroll = () =>
      Math.max(0, track.scrollWidth - track.clientWidth);

    let snapTargets = [0];
    let savedScroll = 0;
    let desiredGrid = false;
    let switching = false;
    let switchTimer = null;
    let statusTimer = null;
    let rafId = 0;

    const scrollToLeft = (left, smooth) => {
      const behavior = smooth && !prefersReduced() ? "smooth" : "auto";
      if (typeof track.scrollTo === "function") {
        track.scrollTo({ left, behavior });
      } else {
        track.scrollLeft = left;
      }
    };

    const computeTargets = () => {
      const max = getMaxScroll();
      if (max <= 1) {
        snapTargets = [0];
        return;
      }
      const trackRect = track.getBoundingClientRect();
      const roundedMax = Math.round(max);
      const points = cards.map((card) => {
        const rect = card.getBoundingClientRect();
        const start = rect.left - trackRect.left + track.scrollLeft;
        return clamp(Math.round(start), 0, roundedMax);
      });
      const unique = Array.from(new Set([0, ...points, roundedMax])).sort(
        (a, b) => a - b,
      );
      snapTargets = unique.filter(
        (value, index) => index === 0 || value - unique[index - 1] > 2,
      );
    };

    const getNearestTarget = (left) => {
      let nearest = snapTargets[0] || 0;
      let best = Infinity;
      snapTargets.forEach((target) => {
        const distance = Math.abs(target - left);
        if (distance < best) {
          best = distance;
          nearest = target;
        }
      });
      return nearest;
    };

    const updateProgress = () => {
      if (!progressFill) return;
      const max = getMaxScroll();
      const progress = max > 0 ? clamp(track.scrollLeft / max, 0, 1) : 0;
      const visible =
        track.scrollWidth > 0
          ? clamp(track.clientWidth / track.scrollWidth, 0, 1)
          : 1;
      progressFill.style.width = `${(visible * 100).toFixed(2)}%`;
      const shift =
        visible > 0 ? (progress * (1 - visible) * 100) / visible : 0;
      progressFill.style.transform = `translateX(${shift.toFixed(2)}%)`;
    };

    const getVisibleRange = () => {
      const trackRect = track.getBoundingClientRect();
      const visible = [];
      let bestIndex = 0;
      let bestRatio = -1;

      cards.forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const shown = Math.max(
          0,
          Math.min(rect.right, trackRect.right) -
            Math.max(rect.left, trackRect.left),
        );
        const ratio = rect.width > 0 ? shown / rect.width : 0;
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestIndex = index;
        }
        if (ratio >= 0.5) visible.push(index);
      });

      return visible.length ? visible : [bestIndex];
    };

    const updatePosition = () => {
      if (!positionEl) return;
      if (isGrid()) {
        positionEl.textContent = `1–${total}`;
        return;
      }
      const visible = getVisibleRange();
      const first = visible[0] + 1;
      const last = visible[visible.length - 1] + 1;
      positionEl.textContent =
        first === last ? String(first) : `${first}–${last}`;
    };

    const updateControls = () => {
      const max = getMaxScroll();
      const left = track.scrollLeft;
      if (prevBtn) prevBtn.disabled = isGrid() || left <= 2;
      if (nextBtn) nextBtn.disabled = isGrid() || left >= max - 2;
      updateProgress();
      updatePosition();
    };

    const refresh = () => {
      computeTargets();
      updateControls();
    };

    const step = (direction) => {
      if (isGrid()) return;
      computeTargets();
      const left = track.scrollLeft;
      let targetIndex = -1;
      if (direction > 0) {
        targetIndex = snapTargets.findIndex((target) => target > left + 2);
      } else {
        for (let index = snapTargets.length - 1; index >= 0; index -= 1) {
          if (snapTargets[index] < left - 2) {
            targetIndex = index;
            break;
          }
        }
      }
      if (targetIndex === -1) return;
      scrollToLeft(snapTargets[targetIndex], true);
    };

    const announceView = () => {
      if (!statusEl || isGrid()) return;
      const trackRect = track.getBoundingClientRect();
      const visible = [];
      cards.forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const shown =
          Math.min(rect.right, trackRect.right) -
          Math.max(rect.left, trackRect.left);
        if (shown > rect.width * 0.25) visible.push(index);
      });
      if (!visible.length) return;
      const first = visible[0] + 1;
      const last = visible[visible.length - 1] + 1;
      statusEl.textContent =
        first === last
          ? `Showing project ${first} of ${total}.`
          : `Showing projects ${first} to ${last} of ${total}.`;
    };

    const scheduleStatus = () => {
      if (!statusEl || isGrid()) return;
      window.clearTimeout(statusTimer);
      statusTimer = window.setTimeout(announceView, 160);
    };

    /* Drag-to-scroll (mouse/pen only; touch uses native scrolling) */
    const DRAG_THRESHOLD = 6;
    let dragPointer = null;
    let dragStartX = 0;
    let dragStartScroll = 0;
    let dragActive = false;
    let snapLocked = false;
    let settleTimer = null;
    let snapFallback = null;
    let suppressClick = false;
    let suppressTimer = null;

    const lockSnap = () => {
      if (snapLocked) return;
      snapLocked = true;
      section.classList.add("is-snap-locked");
    };

    const releaseSnap = () => {
      if (!snapLocked) return;
      snapLocked = false;
      window.clearTimeout(snapFallback);
      window.clearTimeout(settleTimer);
      section.classList.remove("is-snap-locked");
      updateControls();
    };

    const suppressNextClick = () => {
      suppressClick = true;
      window.clearTimeout(suppressTimer);
      suppressTimer = window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    };

    const endDrag = (event) => {
      if (dragPointer === null) return;
      if (event && event.pointerId !== dragPointer) return;
      const wasActive = dragActive;
      const pointerId = dragPointer;
      dragPointer = null;
      dragActive = false;
      section.classList.remove("is-dragging");

      if (
        wasActive &&
        typeof track.hasPointerCapture === "function" &&
        track.hasPointerCapture(pointerId)
      ) {
        try {
          track.releasePointerCapture(pointerId);
        } catch (error) {
          /* Pointer capture may already be released. */
        }
      }

      if (!wasActive) return;

      suppressNextClick();
      computeTargets();
      const target = getNearestTarget(track.scrollLeft);

      if (prefersReduced() || Math.abs(track.scrollLeft - target) < 1) {
        track.scrollLeft = target;
        releaseSnap();
        return;
      }

      scrollToLeft(target, true);
      window.clearTimeout(snapFallback);
      snapFallback = window.setTimeout(releaseSnap, 900);
    };

    track.addEventListener("dragstart", (event) => event.preventDefault());

    track.addEventListener("selectstart", (event) => {
      if (dragPointer !== null) event.preventDefault();
    });

    track.addEventListener("pointerdown", (event) => {
      if (isGrid()) return;
      if (event.pointerType === "touch") return;
      if (event.button !== 0) return;
      dragPointer = event.pointerId;
      dragStartX = event.clientX;
      dragStartScroll = track.scrollLeft;
      dragActive = false;
    });

    track.addEventListener("pointermove", (event) => {
      if (dragPointer === null || event.pointerId !== dragPointer) return;
      const dx = event.clientX - dragStartX;
      if (!dragActive) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        dragActive = true;
        lockSnap();
        section.classList.add("is-dragging");
        if (typeof track.setPointerCapture === "function") {
          try {
            track.setPointerCapture(dragPointer);
          } catch (error) {
            /* Pointer capture is an enhancement. */
          }
        }
      }
      if (event.cancelable) event.preventDefault();
      track.scrollLeft = dragStartScroll - dx;
    });

    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);

    track.addEventListener(
      "scroll",
      () => {
        if (isGrid()) return;
        if (!rafId) {
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            updateControls();
          });
        }
        scheduleStatus();
        if (snapLocked && !dragActive) {
          window.clearTimeout(settleTimer);
          settleTimer = window.setTimeout(releaseSnap, 160);
        }
      },
      { passive: true },
    );

    if ("onscrollend" in window) {
      track.addEventListener("scrollend", () => {
        if (snapLocked && !dragActive) releaseSnap();
      });
    }

    track.addEventListener(
      "click",
      (event) => {
        if (!suppressClick) return;
        suppressClick = false;
        window.clearTimeout(suppressTimer);
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );

    track.addEventListener("keydown", (event) => {
      if (isGrid()) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      }
    });

    if (prevBtn) prevBtn.addEventListener("click", () => step(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => step(1));

    const applyMode = (grid) => {
      if (grid) {
        savedScroll = track.scrollLeft;
        window.clearTimeout(statusTimer);
        section.classList.add("is-grid");
        track.removeAttribute("aria-roledescription");
        track.removeAttribute("aria-describedby");
        track.removeAttribute("tabindex");
        if (statusEl) statusEl.textContent = `Showing all ${total} projects.`;
        if (prevBtn) prevBtn.disabled = true;
        if (nextBtn) nextBtn.disabled = true;
        updateProgress();
        updatePosition();
        return;
      }
      section.classList.remove("is-grid");
      track.setAttribute("aria-roledescription", "carousel");
      track.setAttribute("aria-describedby", "projects-instructions");
      track.setAttribute("tabindex", "0");
      computeTargets();
      track.scrollLeft = clamp(savedScroll, 0, getMaxScroll());
      refresh();
      scheduleStatus();
      window.requestAnimationFrame(refresh);
    };

    const scheduleMode = () => {
      if (prefersReduced()) {
        window.clearTimeout(switchTimer);
        switching = false;
        track.classList.remove("is-switching");
        applyMode(desiredGrid);
        return;
      }
      if (switching) return;
      switching = true;
      track.classList.add("is-switching");
      switchTimer = window.setTimeout(() => {
        switching = false;
        applyMode(desiredGrid);
        track.classList.remove("is-switching");
      }, 140);
    };

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        desiredGrid = !desiredGrid;
        toggleBtn.setAttribute("aria-pressed", String(desiredGrid));
        scheduleMode();
      });
    }

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => {
        if (!isGrid()) refresh();
      });
      observer.observe(track);
    } else {
      window.addEventListener("resize", () => {
        if (!isGrid()) refresh();
      });
    }

    refresh();
  }

  /* ------------------------------------------------------------------------ *
   * Contact — copy email, toast feedback, and Netlify Forms AJAX submission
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
      const previousFocus = document.activeElement;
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
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus({ preventScroll: true });
      }
      return copied;
    };

    document.querySelectorAll("[data-copy-email]").forEach((button) => {
      button.addEventListener("click", async () => {
        const email = button.getAttribute("data-copy-email");
        if (!email) return;
        try {
          const copied = await copyText(email);
          showToast(copied ? `Email copied: ${email}` : `Email: ${email}`);
        } catch (error) {
          showToast(`Email: ${email}`);
        }
      });
    });

    const form = document.querySelector("[data-contact-form]");
    if (!form) return;

    const status = form.querySelector("[data-form-status]");
    const submit = form.querySelector("[data-submit]");
    const submitLabel = form.querySelector("[data-submit-label]");
    const submitIdleLabel = submitLabel ? submitLabel.textContent : "";
    let sending = false;

    const clearStatus = () => {
      if (!status) return;
      status.replaceChildren();
      status.classList.remove("is-visible", "is-success", "is-error");
    };

    const setStatus = (kind, nodes) => {
      if (!status) return;
      status.replaceChildren(...nodes);
      status.classList.add("is-visible", `is-${kind}`);
    };

    const createLink = (text, href, external = false) => {
      const anchor = document.createElement("a");
      anchor.textContent = text;
      anchor.href = href;
      if (external) {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      }
      return anchor;
    };

    const showSuccess = () => {
      setStatus("success", [
        document.createTextNode("Thanks, your message was sent."),
      ]);
    };

    const showError = () => {
      setStatus("error", [
        document.createTextNode(
          "Your message couldn’t be sent. Please try again, or email ",
        ),
        createLink("wolf.valentyn@gmail.com", "mailto:wolf.valentyn@gmail.com"),
        document.createTextNode(", or message me on "),
        createLink("Telegram", "https://t.me/akio_q", true),
        document.createTextNode(" or "),
        createLink(
          "Discord",
          "https://discordapp.com/users/579585472821723136",
          true,
        ),
        document.createTextNode("."),
      ]);
    };

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (sending) return;
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      sending = true;
      const submitWasFocused = document.activeElement === submit;
      clearStatus();
      form.setAttribute("aria-busy", "true");

      if (submit) submit.disabled = true;
      if (submitLabel) submitLabel.textContent = "Sending…";

      try {
        const formData = new FormData(form);
        const response = await fetch("/", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(formData).toString(),
        });
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }
        form.reset();
        showSuccess();
      } catch (error) {
        showError();
      } finally {
        sending = false;
        form.removeAttribute("aria-busy");
        if (submit) {
          submit.disabled = false;
          if (
            submitWasFocused &&
            document.activeElement === document.body &&
            typeof submit.focus === "function"
          ) {
            submit.focus({ preventScroll: true });
          }
        }
        if (submitLabel) submitLabel.textContent = submitIdleLabel;
      }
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
  initProjects();
  initContact();
  initYear();
})();
