/* KMR multi-select: every <select data-multi> becomes a tick-box dropdown (search, Select all / Clear, several choices at once).
   The original <select> stays in the page as a hidden <select multiple> so the app keeps reading it; read the choices with
   KMRmulti.value(el) -> "a, b, c". New selects drawn later are picked up automatically. */
(function () {
  const css = `.kms{position:relative;display:inline-block;min-width:240px;max-width:100%}
.kms-b{width:100%;text-align:left;padding:8px 30px 8px 10px;border:1px solid var(--line,#cbd5e1);border-radius:8px;background:#fff;cursor:pointer;font:inherit;position:relative;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kms-b:after{content:"▾";position:absolute;right:10px;top:50%;transform:translateY(-50%);color:#64748b}
.kms-p{position:absolute;z-index:50;left:0;top:calc(100% + 4px);min-width:100%;max-width:420px;background:#fff;border:1px solid var(--line,#cbd5e1);border-radius:10px;box-shadow:0 10px 30px rgba(15,23,42,.15);padding:8px;display:none}
.kms.on .kms-p{display:block}.kms-s{width:100%;padding:7px 9px;border:1px solid #e2e8f0;border-radius:7px;margin-bottom:6px;font:inherit}
.kms-a{display:flex;gap:12px;font-size:13px;margin:0 0 6px 2px}.kms-a a{cursor:pointer;color:var(--accent,#0e7490)}
.kms-l{max-height:260px;overflow:auto}.kms-l label{display:flex;gap:8px;align-items:center;padding:6px 6px;border-radius:6px;cursor:pointer;font-size:14px}
.kms-l label:hover{background:#f1f5f9}.kms-l input{width:auto;margin:0}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const value = (sel) => [...sel.options].filter((o) => o.selected && o.value).map((o) => o.value).join(", ");
  function build(sel) {
    if (sel.dataset.kms) return; sel.dataset.kms = "1";
    const ph = (sel.options[0] && !sel.options[0].value ? sel.options[0].textContent : "Choose…").replace(/…$/, "");
    sel.multiple = true; sel.style.display = "none";
    const w = document.createElement("div"); w.className = "kms"; if (sel.style.maxWidth) w.style.maxWidth = sel.style.maxWidth;
    w.innerHTML = `<button type="button" class="kms-b"></button><div class="kms-p"><input class="kms-s" placeholder="Search…"><div class="kms-a"><a data-a="1">Select all</a><a data-a="0">Clear</a></div><div class="kms-l"></div></div>`;
    sel.parentNode.insertBefore(w, sel.nextSibling);
    const btn = w.querySelector(".kms-b"), list = w.querySelector(".kms-l"), q = w.querySelector(".kms-s");
    const opts = () => [...sel.options].filter((o) => o.value);
    const label = () => { const n = opts().filter((o) => o.selected); btn.textContent = n.length ? (n.length <= 2 ? n.map((o) => o.textContent).join(", ") : n.length + " selected") : ph + "…"; };
    const draw = () => { const f = q.value.trim().toLowerCase();
      list.innerHTML = opts().map((o, i) => (f && !o.textContent.toLowerCase().includes(f) ? "" : `<label><input type="checkbox" data-i="${i}" ${o.selected ? "checked" : ""}> ${o.textContent.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</label>`)).join("") || '<div style="padding:6px;color:#64748b;font-size:13px">Nothing found.</div>'; };
    list.addEventListener("change", (e) => { const i = e.target.dataset.i; if (i == null) return; opts()[+i].selected = e.target.checked; label(); sel.dispatchEvent(new Event("change", { bubbles: true })); });
    w.querySelectorAll("[data-a]").forEach((a) => (a.onclick = () => { const on = a.dataset.a === "1", f = q.value.trim().toLowerCase(); opts().forEach((o) => { if (!f || o.textContent.toLowerCase().includes(f)) o.selected = on; }); draw(); label(); sel.dispatchEvent(new Event("change", { bubbles: true })); }));
    q.oninput = draw;
    btn.onclick = () => { const open = !w.classList.contains("on"); document.querySelectorAll(".kms.on").forEach((x) => x.classList.remove("on")); if (open) { w.classList.add("on"); q.value = ""; draw(); q.focus(); } };
    // the app clears a choice by setting .value = "" : keep the tick boxes in step
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    Object.defineProperty(sel, "value", { configurable: true, get() { return value(sel); }, set(v) { const want = String(v || "").split(/,\s*/).filter(Boolean); [...sel.options].forEach((o) => (o.selected = want.includes(o.value))); if (!want.length) desc.set.call(sel, ""); label(); } });
    label();
  }
  document.addEventListener("click", (e) => { if (!e.target.closest(".kms")) document.querySelectorAll(".kms.on").forEach((x) => x.classList.remove("on")); });
  const scan = (root) => (root.querySelectorAll ? root.querySelectorAll("select[data-multi]") : []).forEach(build);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches && n.matches("select[data-multi]")) build(n); scan(n); } }))).observe(document.documentElement, { childList: true, subtree: true });
  scan(document);
  window.KMRmulti = { value, build };
})();
