// style_toggle.js
// Forge styles checkbox toggle overlay (safe filtering: GENERATION ONLY)
// v10: FIX Svelte token reuse => checkbox rebind to current token style name
//      (fixes "only first style toggles on every change")

(function () {
  // ===== SETTINGS =====
  const LS_KEY = "forge_style_toggle_state_v10";
  const ENABLE_DEBUG = false;
  const ENABLE_UI = true;

  function log(...args) {
    if (ENABLE_DEBUG) console.log("[style-toggle]", ...args);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return {};
      const obj = JSON.parse(raw);
      return obj && typeof obj === "object" ? obj : {};
    } catch {
      return {};
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state || {}));
    } catch {}
  }

  // ===== STRING NORMALIZATION =====
  function normalizeName(s) {
    if (typeof s !== "string") return "";
    try {
      s = s.normalize("NFKC");
    } catch {}
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, ""); // zero-width
    s = s.replace(/\s+/g, " ").trim(); // collapse spaces
    return s;
  }

  function resolveStateKey(state, candidate) {
    const c = normalizeName(candidate);
    if (!c) return "";
    if (Object.prototype.hasOwnProperty.call(state, c)) return c;

    const cl = c.toLowerCase();
    for (const k of Object.keys(state)) {
      const nk = normalizeName(k);
      if (!nk) continue;
      if (nk.toLowerCase() === cl) return k; // reuse existing key
    }
    return "";
  }

  // ===== DOM HELPERS =====
  function isElement(el) {
    return el && typeof el === "object" && el.nodeType === 1;
  }

  function getTextContentSafe(el) {
    if (!isElement(el)) return "";
    return normalizeName((el.textContent || "").replace(/\u00d7/g, "")); // remove ×
  }

  function getTokenName(tokenEl) {
    if (!isElement(tokenEl)) return "";

    const attrCandidates = [
      tokenEl.getAttribute("data-value"),
      tokenEl.getAttribute("data-label"),
      tokenEl.getAttribute("title"),
      tokenEl.getAttribute("aria-label"),
    ]
      .filter(Boolean)
      .map((s) => normalizeName(String(s)))
      .filter(Boolean);

    if (attrCandidates.length) return attrCandidates[0];

    const labelEl =
      tokenEl.querySelector?.(".token-label") ||
      tokenEl.querySelector?.("span") ||
      tokenEl;

    let t = getTextContentSafe(labelEl);
    t = normalizeName(t.replace(/\s*×\s*/g, " "));
    return t;
  }

  // ===== SCOPE: ONLY "Styles" MULTISELECTS =====
  function isStylesMultiselect(root) {
    if (!isElement(root)) return false;
    const id = String(root.id || "");
    const title = String(root.getAttribute?.("title") || "");
    // Forge uses ids like txt2img_styles / img2img_styles and title "Styles".
    if (id.endsWith("_styles")) return true;
    if (title === "Styles") return true;
    // Extra safety: sometimes the id lives on an ancestor wrapper.
    const anc = root.closest?.("div[id$='_styles'][class*='multiselect']") || root.closest?.("div[id$='_styles']");
    if (anc) return true;
    return false;
  }

  function findMultiselectRoot(fromEl) {
    if (!isElement(fromEl)) return null;
    return (
      fromEl.closest?.(".multiselect") ||
      fromEl.closest?.(".svelte-multiselect") ||
      fromEl.closest?.(".svelte-select") ||
      fromEl.closest?.("[data-testid='multiselect']") ||
      null
    );
  }

  // ===== CHECKBOX INJECTION / REBINDING =====
  function setDefaultTrueIfMissing(state, key) {
    if (!Object.prototype.hasOwnProperty.call(state, key)) {
      state[key] = true;
      return true;
    }
    return false;
  }

  function applyCheckboxState(cb, styleKey) {
    const st = loadState();
    const k = resolveStateKey(st, styleKey) || styleKey;

    const changed = setDefaultTrueIfMissing(st, k);
    if (changed) saveState(st);

    cb.checked = st[k] !== false; // default true
  }

  // Current set of style keys selected in the UI (used to detect re-add).
  let __activeStyleKeys = new Set();

  function ensureCheckboxOnToken(tokenEl, isNewSelection) {
    const rawName = getTokenName(tokenEl);
    if (!rawName) return;

    // Only inject into the Styles multiselect.
    const msRoot = findMultiselectRoot(tokenEl);
    if (!msRoot || !isStylesMultiselect(msRoot)) return;

    const state = loadState();
    const key = resolveStateKey(state, rawName) || normalizeName(rawName);
    if (!key) return;

    let cb = tokenEl.querySelector("input.style-toggle-checkbox");

    if (!cb) {
      cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "style-toggle-checkbox";

      // Minimal styling
      cb.style.marginRight = "6px";
      cb.style.transform = "scale(0.95)";
      cb.style.verticalAlign = "middle";

      // IMPORTANT: prevent token click/remove/drag interactions
      cb.addEventListener("mousedown", (e) => e.stopPropagation());
      cb.addEventListener("click", (e) => e.stopPropagation());

      // Change handler persists checkbox state for CURRENT dataset styleName
      cb.addEventListener("change", () => {
        const st = loadState();
        const ds = normalizeName(cb.dataset.styleName || "");
        const k =
          resolveStateKey(st, ds) ||
          ds;

        if (!k) return;

        st[k] = !!cb.checked;
        saveState(st);
        log("toggle:", k, "=>", cb.checked ? "ENABLED" : "DISABLED");
      });

      // --- FIX: prevent <label> default behavior toggling the checkbox when clicking/dragging empty space ---
      const labelHost =
        (tokenEl.tagName === "LABEL" ? tokenEl : tokenEl.closest?.("label")) || null;

      if (labelHost && !labelHost.dataset.styleToggleGuardInstalled) {
        labelHost.dataset.styleToggleGuardInstalled = "1";

        const shouldAllow = (target) => {
          if (!target) return false;
          if (target.closest?.("input.style-toggle-checkbox")) return true;
          if (target.closest?.("button,a,[role='button']")) return true;
          return false;
        };

        labelHost.addEventListener(
          "click",
          (e) => {
            if (shouldAllow(e.target)) return;
            e.preventDefault();
          },
          true
        );

        labelHost.addEventListener(
          "mouseup",
          (e) => {
            if (shouldAllow(e.target)) return;
            e.preventDefault();
          },
          true
        );
      }

      tokenEl.insertBefore(cb, tokenEl.firstChild);
    }

    // ---- REBIND (this is the key fix) ----
    // Svelte can reuse the first token DOM node and just change its label.
    // If we don't update dataset/style binding every scan, the first checkbox
    // will "flip" seemingly at random.
    const currentBound = normalizeName(cb.dataset.styleName || "");
    if (currentBound !== key) {
      cb.dataset.styleName = key;
      log("rebind checkbox:", currentBound, "=>", key);
    }

    // Ensure state exists and apply it.
    // IMPORTANT: if the style was just selected (re-added), force it ON regardless of previous stored OFF.
    {
      const st2 = loadState();
      const realKey = resolveStateKey(st2, key) || key;
      if (isNewSelection) {
        st2[realKey] = true;
        saveState(st2);
        cb.checked = true;
      } else {
        const changed = setDefaultTrueIfMissing(st2, realKey);
        if (changed) saveState(st2);
        cb.checked = st2[realKey] !== false;
      }
    }
  }

  // ===== BULK TOGGLE (enable/disable all selected styles) =====
  function getCheckboxesInRoot(root) {
    if (!isElement(root)) return [];
    return Array.from(root.querySelectorAll("input.style-toggle-checkbox"));
  }

  function computeAllChecked(checkboxes) {
    if (!checkboxes.length) return true;
    return checkboxes.every((cb) => cb.checked);
  }

  function updateBulkButtonVisual(root, btn) {
    const checkboxes = getCheckboxesInRoot(root);
    const allOn = computeAllChecked(checkboxes);
    btn.classList.toggle("style-toggle-bulk-all-off", !allOn);
  }

  function ensureBulkToggleButton(root) {
    if (!isElement(root) || !isStylesMultiselect(root)) return;
    if (!root.querySelector("input.style-toggle-checkbox")) return;

    let btn = root.querySelector(".style-toggle-bulk-btn");
    if (btn) {
      updateBulkButtonVisual(root, btn);
      return;
    }

    const forgeClear = root.querySelector(".token-remove.remove-all");
    if (!forgeClear) return;
    const host = forgeClear.parentElement || root;

    btn = document.createElement("div");
    btn.className = "style-toggle-bulk-btn";
    btn.setAttribute("role", "button");
    btn.setAttribute("tabindex", "0");
    btn.setAttribute("aria-label", "Toggle all styles");
    btn.title = "Toggle all styles";

    // Required icon: double-circle glyph
    btn.textContent = "◎";

    // Prevent opening/closing the dropdown or triggering selection drag
    btn.addEventListener("mousedown", (e) => {
      e.stopPropagation();
      e.preventDefault();
    });

    function doBulkToggle() {
      const checkboxes = getCheckboxesInRoot(root);
      if (!checkboxes.length) return;

      // Toggle rule:
      // - If any are enabled => disable all
      // - If all are disabled => enable all
      const anyOn = checkboxes.some((cbx) => cbx.checked);
      const target = !anyOn;

      const st = loadState();
      for (const cbx of checkboxes) {
        const ds = normalizeName(cbx.dataset.styleName || "");
        const k = resolveStateKey(st, ds) || ds;
        if (!k) continue;
        st[k] = !!target;
        cbx.checked = !!target;
      }
      saveState(st);
      updateBulkButtonVisual(root, btn);
    }

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      doBulkToggle();
    });

    btn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        doBulkToggle();
      }
    });

    host.insertBefore(btn, forgeClear);
    updateBulkButtonVisual(root, btn);
  }

  function getStylesRoots() {
    const candidates = Array.from(
      document.querySelectorAll(
        "div.multiselect[id$='_styles'], div[class*='multiselect'][title='Styles']"
      )
    );
    return candidates.filter((r) => isStylesMultiselect(r));
  }

  function installCheckboxes() {
    if (!ENABLE_UI) return;

    const tokenSelectors = [".token", ".selected-item", ".chip"];

    let scheduled = false;
    function scan() {
      scheduled = false;

      const roots = getStylesRoots();
      const newActive = new Set();

      // First pass: gather keys of currently selected styles
      for (const root of roots) {
        const tokens = root.querySelectorAll(tokenSelectors.join(","));
        for (const t of tokens) {
          const name = getTokenName(t);
          const k = normalizeName(name);
          if (k) newActive.add(k);
        }
      }

      // Second pass: inject checkboxes only for styles and detect re-add
      for (const root of roots) {
        const tokens = root.querySelectorAll(tokenSelectors.join(","));
        for (const t of tokens) {
          const name = getTokenName(t);
          const k = normalizeName(name);
          if (!k) continue;
          const isNew = !__activeStyleKeys.has(k);
          ensureCheckboxOnToken(t, isNew);
        }
        ensureBulkToggleButton(root);
      }

      // Prune saved state: keep only styles that are currently selected.
      // This ensures that if a style was removed and selected again later, it starts enabled.
      {
        const st = loadState();
        let changed = false;
        for (const key of Object.keys(st)) {
          const nk = normalizeName(key);
          if (!newActive.has(nk)) {
            delete st[key];
            changed = true;
          }
        }
        if (changed) saveState(st);
      }

      __activeStyleKeys = newActive;
    }

    function scheduleScan() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(scan);
    }

    scheduleScan();

    const mo = new MutationObserver(() => scheduleScan());
    mo.observe(document.body, { childList: true, subtree: true });
  }

  // ===== REQUEST FILTERING (GENERATION ONLY) =====
  function tryParseJSON(bodyStr) {
    try {
      return JSON.parse(bodyStr);
    } catch {
      return null;
    }
  }

  function looksLikeGenerationPayload(parsed) {
    if (!parsed || typeof parsed !== "object") return false;
    if (!Array.isArray(parsed.data)) return false;

    const data = parsed.data;

    if (data.length < 15) return false;

    let hasLongString = false;
    for (const v of data) {
      if (typeof v === "string" && v.length >= 25) {
        hasLongString = true;
        break;
      }
    }
    if (!hasLongString) return false;

    return true;
  }

  function isGenerationEndpoint(url) {
    if (!url || typeof url !== "string") return false;
    if (url.includes("queue/join")) return true;
    if (url.includes("/run/predict")) return true;
    if (url.includes("/api/predict")) return true;
    return false;
  }

  function filterStylesInsideParsed(parsed) {
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.data)) return parsed;

    const st = loadState();

    for (let i = 0; i < parsed.data.length; i++) {
      const v = parsed.data[i];
      if (!Array.isArray(v)) continue;
      if (!v.every((x) => typeof x === "string")) continue;
      if (v.length > 200) continue;

      const filtered = v.filter((name) => {
        const n = normalizeName(name);
        const k = resolveStateKey(st, n) || n;
        return st[k] !== false;
      });

      if (filtered.length !== v.length) {
        log(`FILTER data[${i}]`, v, "=>", filtered);
        parsed.data[i] = filtered;
      }
    }

    return parsed;
  }

  function installInterceptors() {
    // ---- fetch ----
    const origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = async function (input, init) {
        try {
          const url = typeof input === "string" ? input : input?.url || "";
          if (init && typeof init.body === "string" && isGenerationEndpoint(url)) {
            const parsed = tryParseJSON(init.body);
            if (looksLikeGenerationPayload(parsed)) {
              const filtered = filterStylesInsideParsed(parsed);
              init = Object.assign({}, init, { body: JSON.stringify(filtered) });
            }
          }
        } catch {
          // never break requests
        }
        return origFetch.apply(this, arguments);
      };
    }

    // ---- XHR ----
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function () {
      try {
        this.__styleToggleUrl = arguments[1];
      } catch {}
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function (body) {
      try {
        const url = this.__styleToggleUrl || "";
        if (typeof body === "string" && isGenerationEndpoint(url)) {
          const parsed = tryParseJSON(body);
          if (looksLikeGenerationPayload(parsed)) {
            const filtered = filterStylesInsideParsed(parsed);
            body = JSON.stringify(filtered);
          }
        }
      } catch {
        // never break XHR
      }
      return origSend.call(this, body);
    };
  }

  // ===== INIT =====
  function start() {
    try {
      installInterceptors();
      installCheckboxes();
      log("Style toggle ready.");
    } catch (e) {
      console.warn("[style-toggle] init failed:", e);
    }
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
