/* KMR Apps — shared helper for every tool page:
   • "← KMR Apps" button back to the customer's own portal (remembered when the portal was opened)
   • in sample-data mode (?demo=1): a banner, and "Use my company's data" opens the subscription screen */
(function () {
  "use strict";
  { const sc = document.createElement("script"); sc.src = "/it/apps/kmr-table.js"; sc.defer = true; document.head.append(sc); }
  /* phones: the title bar must not freeze half the screen. It becomes compact (title on one or two lines, plant on its own line) and scrolls away;
     the menu (tab bar) stays fixed at the top instead, so it is always visible. */
  { const m = document.createElement("style"); m.textContent = "@media (max-width:820px){body>header{position:relative!important;top:auto!important;flex-wrap:wrap;row-gap:6px;padding:8px 12px!important}body>header>div{flex:1 1 0!important;min-width:0!important}body>header h1{font-size:15.5px!important;line-height:1.25!important;margin:0!important}body>header small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}body>header .clogo{width:36px!important;height:36px!important}body>header .kmr-plant{order:9;flex:1 1 100%;margin:0!important;max-width:100%!important;justify-content:center}body>header .kmr-plant select{max-width:100%}main>.tabs2,main>#tabs,body>.tabs2,body>#tabs,body>nav.tabs{position:sticky!important;top:0!important;z-index:35;background:var(--bg,#f4f6fb)}}"; document.head.append(m); }
  { const sd = document.createElement("script"); sd.src = "/it/apps/kmr-dev.js"; document.head.append(sd); }   // developer-only "Sample data" button in the footer
  { const sr = document.createElement("script"); sr.src = "/it/apps/kmr-report.js"; document.head.append(sr); }   // report frame: customer logo, unique reference, format revision footer on every printed page
  /* The saved KMR Apps portal info ("kmr-portal") is rewritten by several tools without the plant list, which made the plant name vanish from the title bar and footer.
     The plant list is therefore also kept under its own key and put back whenever the saved portal belongs to one of those plants. */
  const loadPortal = () => {
    let p = null; try { p = JSON.parse(localStorage.getItem("kmr-portal") || "null"); } catch (e) {}
    try {
      let st = {}; try { st = JSON.parse(localStorage.getItem("kmr-plants") || "{}") || {}; } catch (e) {}
      if (p && Array.isArray(p.plants) && p.plants.length) { st = { list: p.plants, all: p.all }; localStorage.setItem("kmr-plants", JSON.stringify(st)); }
      else if (p && Array.isArray(st.list) && st.list.some((x) => x.slug === p.slug)) { p.plants = st.list; if (p.all === undefined && st.all !== undefined) p.all = st.all; }
    } catch (e) {}
    return p;
  };
  let portal = loadPortal();
  const demo = /[?&]demo=1(&|$)/.test(location.search);
  const tool = /balloon/.test(location.pathname) ? "balloon" : /pd\.html/.test(location.pathname) ? "pd" : /capacity/.test(location.pathname) ? "capacity" : /sales\.html/.test(location.pathname) ? "sales" : /calibration/.test(location.pathname) ? "calib" : /apqp\.html/.test(location.pathname) ? "apqp" : /ppap\.html/.test(location.pathname) ? "ppap" : /rmp\.html/.test(location.pathname) ? "rmp" : /mmd\.html/.test(location.pathname) ? "mmd" : /mnt\.html/.test(location.pathname) ? "mnt" : /tlp\.html/.test(location.pathname) ? "tlp" : /csp\.html/.test(location.pathname) ? "csp" : /mom\.html/.test(location.pathname) ? "mom" : /cad\.html/.test(location.pathname) ? "cad" : /hrm\.html/.test(location.pathname) ? "hrms" : /tasks\.html/.test(location.pathname) ? "tsk" : /layout\.html/.test(location.pathname) ? "layout" : /msa\.html/.test(location.pathname) ? "msa" : /spc\.html/.test(location.pathname) ? "spc" : /crm\.html/.test(location.pathname) ? "crm" : /d8\.html/.test(location.pathname) ? "d8" : /qms\.html/.test(location.pathname) ? "qms" : /aud\.html/.test(location.pathname) ? "aud" : /office\.html/.test(location.pathname) ? "off" : /connect\.html/.test(location.pathname) ? "connect" : /cctv\.html/.test(location.pathname) ? "cctv" : /announce\.html/.test(location.pathname) ? "announce" : "";
  const css = document.createElement("style");
  css.textContent = `body{padding-bottom:30px}
  .side{height:calc(100vh - 30px)!important}
  .kmr-foot{position:fixed;left:0;right:0;bottom:0;z-index:8998;height:30px;display:flex;align-items:center;justify-content:center;gap:5px;background:rgba(255,255,255,.96);border-top:1px solid #E3E8EF;font:500 12.5px "Segoe UI",Arial,sans-serif;color:#6B788C}
  .kmr-foot{justify-content:space-between;padding:0 12px}.kmr-foot .kmr-slot{flex:1 1 0;min-width:0;display:flex}
  .kmr-foot a{color:#0B2A6F;font-weight:700;text-decoration:none}.kmr-foot a:hover{text-decoration:underline}
  .kmr-foot a.kmr-back{position:static;color:#fff;padding:3px 12px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;box-shadow:none;z-index:9000;display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:linear-gradient(90deg,#7C3AED,#DB2777);color:#fff;font:700 13.5px "Segoe UI",Arial;text-decoration:none;box-shadow:0 10px 26px -8px rgba(124,58,237,.6)}
  .kmr-demo{position:sticky;top:0;z-index:8999;display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;padding:8px 14px;background:linear-gradient(90deg,#1e1b4b,#4c1d95);color:#fff;font:600 13.5px "Segoe UI",Arial}
  .kmr-demo button{border:0;border-radius:999px;padding:6px 14px;font:700 13px "Segoe UI",Arial;cursor:pointer;color:#1a1305;background:linear-gradient(180deg,#ffe08a,#f3c55a 45%,#c9962b)}
  .kmr-veil{position:fixed;inset:0;z-index:9100;background:rgba(10,7,32,.55);display:grid;place-items:center;padding:20px}
  .kmr-dlg{background:#fff;color:#16233A;border-radius:18px;max-width:430px;padding:26px;box-shadow:0 30px 80px rgba(0,0,0,.35);font:15px/1.5 "Segoe UI",Arial;border-top:4px solid #7C3AED}
  .kmr-dlg h3{margin:0 0 8px;font-size:21px}.kmr-dlg p{color:#5E6B7E;margin:0 0 18px}
  .kmr-dlg a,.kmr-dlg button{display:inline-block;margin-right:8px;border-radius:12px;padding:11px 18px;font:700 14px "Segoe UI",Arial;text-decoration:none;cursor:pointer;border:1px solid #E3E8EF;background:#fff;color:#16233A}
  .kmr-dlg a.go{border:0;color:#fff;background:linear-gradient(90deg,#7C3AED,#DB2777,#F59E0B)}`;
  document.head.append(css);
  // the customer's logo as the browser-tab icon (remembered by their KMR Apps page)
  if (portal && portal.logo) {
    const setIcon = () => {
      const cur = document.querySelectorAll('link[rel~="icon"]');
      if (cur.length === 1 && cur[0].href === portal.logo) return;
      cur.forEach((l) => l.remove());
      const ic = document.createElement("link"); ic.rel = "icon"; ic.href = portal.logo; document.head.append(ic);
    };
    setIcon();
    new MutationObserver(setIcon).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });   // tools that set their own icon keep the customer's
  }
  /* Every screen shows who is signed in (the login id), not just the role: the role chip becomes the e-mail, the role stays as its tooltip. */
  const loginId = () => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k)) { const v = JSON.parse(localStorage.getItem(k)); const u = v && (v.user || (v.currentSession && v.currentSession.user)); if (u && u.email) return u.email; } } } catch (e) {} return ""; };
  const showLogin = () => { const el = document.getElementById("role"); if (!el || demo) return; const em = loginId(); if (!em || !el.textContent.trim() || el.textContent === em) return; el.title = "Role: " + el.textContent.trim(); el.textContent = em; el.style.textTransform = "none"; };
  if (!window.KMR_SSO) document.addEventListener("DOMContentLoaded", () => { showLogin(); new MutationObserver(showLogin).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  /* plant list saved by the KMR Apps page; the switcher keeps the screen the person is on (the part after # in the address) */
  const kmrPlants = () => { try { const pp = JSON.parse(localStorage.getItem("kmr-portal") || "null"); return pp && Array.isArray(pp.plants) ? pp.plants : []; } catch (e) { return []; } };
  const plantSelect = () => {
    const pl = kmrPlants(), cur = new URLSearchParams(location.search).get("co") || (portal && portal.slug);
    const sel = document.createElement("select"); sel.title = "Plant: switch to another unit on this same screen"; sel.className = "kmr-plantsel"; sel.style.cssText = "font:600 12px 'Segoe UI',Arial;border:1px solid #E3E8EF;border-radius:8px;padding:3px 8px;max-width:100%;cursor:pointer;color:#0f172a;background:#fff";
    sel.innerHTML = pl.map((x) => '<option value="' + encodeURIComponent(x.slug) + '"' + (x.slug === cur ? " selected" : "") + ">Plant: " + String(x.main ? "Main" : x.code).replace(/[<>&"]/g, "") + " · " + String(x.name).split(" – ").pop().replace(/[<>&"]/g, "") + "</option>").join("");
    sel.onchange = () => {
      const to = pl.find((x) => encodeURIComponent(x.slug) === sel.value); if (!to) return;
      try { const old = JSON.parse(localStorage.getItem("kmr-portal") || "{}"); localStorage.setItem("kmr-portal", JSON.stringify({ ...old, slug: to.slug, name: to.name })); } catch (e) {}
      const u = new URL(location.href); u.searchParams.set("co", to.slug); u.hash = location.hash; location.href = u.toString();   // same screen, other unit
    };
    Array.from(sel.options).forEach((o) => { o.style.color = "#0f172a"; o.style.background = "#fff"; });   // readable in the dark title bar too
    return sel;
  };
  document.addEventListener("DOMContentLoaded", function () {
    // the standard KMR footer on every tool
    if (!document.querySelector(".kmr-foot")) {
      const f = document.createElement("div"); f.className = "kmr-foot";
      // on a phone (mobile version of the screen) the button goes back to the KMR Mobile buttons screen; on a desktop to the KMR Apps page
      const mob = window.matchMedia && matchMedia("(max-width: 820px)").matches, co = new URLSearchParams(location.search).get("co") || (portal && portal.slug) || "";
      const back = mob && co ? '<a class="kmr-back" href="/it/m.html?co=' + encodeURIComponent(co) + '">← Mobile home</a>'
        : portal && portal.slug ? '<a class="kmr-back" href="/it/app/' + encodeURIComponent(portal.slug) + '">← ' + (portal.name ? String(portal.name).replace(/[<>&]/g, "") + " · " : "") + 'KMR Apps</a>' : "";
      f.innerHTML = '<span class="kmr-slot">' + back + '</span><span>Powered By : <a href="https://www.kmr-groups.com" target="_blank" rel="noopener">KMR Group of Companies</a></span><span class="kmr-slot" style="justify-content:flex-end" id="kmrPlant"></span>';
      document.body.append(f);
      // the plant dropdown lives in the title bar (one only); the footer keeps the plain plant name
    }
    /* The plant / unit being worked in, shown in the title bar of every app (same text as the plant switcher in the footer) */
    (function plantInTitle(again) {
      const esc = (t) => String(t == null ? "" : t).replace(/[<>&"]/g, "");
      if (again) portal = loadPortal();
      const sp = new URLSearchParams(location.search), cur = sp.get("co") || (portal && portal.slug) || "";
      const pl = portal && Array.isArray(portal.plants) ? portal.plants : [];
      let label = "", tip = "";
      if (sp.get("scope") === "all") { label = "All plants"; tip = "All plants of the company, added up"; }
      else { const x = pl.find((y) => y.slug === cur); if (x) { label = (x.main ? "Main" : x.code) + " · " + String(x.name).split(" – ").pop(); tip = x.name; } }
      if (plantInTitle.done) return;
      if (!label) {   // the plant list is saved by the KMR Apps page and can arrive a moment after this tool opened: look again instead of leaving the title bar without the plant
        if (!again) { [800, 2500, 6000].forEach((ms) => setTimeout(() => plantInTitle(true), ms)); window.addEventListener("storage", (e) => { if (e.key === "kmr-portal") plantInTitle(true); }); }
        return;
      }
      plantInTitle.done = true;
      const css2 = document.createElement("style");
      css2.textContent = ".kmr-plant{display:inline-flex;align-items:center;gap:6px;margin:0 10px;padding:3px 11px;border-radius:999px;background:rgba(127,127,127,.18);border:1px solid rgba(127,127,127,.4);color:inherit;font:600 12px \"Segoe UI\",Arial,sans-serif;white-space:nowrap;max-width:60vw;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}@media print{.kmr-plant{display:none}}";
      document.head.append(css2);
      const put = () => {
        const h = document.querySelector("header"); if (!h) return;
        if (window.__kmrOwnPlant) { h.querySelectorAll(".kmr-plant").forEach((x) => x.remove()); return; }   // the screen has its own plant dropdown
        let c = h.querySelector(".kmr-plant");
        if (!c) { c = document.createElement("span"); c.className = "kmr-plant"; c.id = "kmrPlantChip"; let an = h.querySelector("h1,h2,.title,.brand"); while (an && an.parentElement !== h) an = an.parentElement; if (an) h.insertBefore(c, an.nextSibling); else h.insertBefore(c, h.children[1] || null); }
        if (pl.length > 1 && sp.get("scope") !== "all") { if (!c.querySelector("select")) { c.textContent = ""; c.append(plantSelect()); c.title = esc(tip); } return; }
        const t = "Plant: " + esc(label); if (c.textContent !== t) { c.textContent = t; c.title = esc(tip); }
      };
      put();
      new MutationObserver(put).observe(document.body, { childList: true, subtree: true });   // a tool that redraws its header keeps the plant
    })();
    if (demo) {
      // Sample-data mode: explore the sample only; real work (own files, import, export, new work) needs a subscription
      const ALLOW = /sample|keep exploring|close|kmr apps|use my company|fit|zoom|^[-+−]$|drawing \+ table|side by side|^table$|^drawing$|settings|report details|find dimensions|renumber|mark sc|german|english|next|back|previous|welcome|help/i;
      const BLOCK = /open drawing|choose file|upload|import|export|pdf|csv|excel|save|^new\b|\+ ?new|send to|open a project|^projects$|delete|rename|share|print|download|add balloon|sign in|log ?in/i;
      const gate = (e) => {
        const el = e.target.closest && e.target.closest("button, a, label, [role=button], input[type=file]");
        if (!el || el.closest(".kmr-demo, .kmr-veil, .kmr-back")) return;
        const txt = (el.innerText || el.value || el.getAttribute("aria-label") || el.title || "").trim().replace(/\s+/g, " ");
        if (["bOpen", "bNew", "bProjects", "bSave", "bExport"].includes(el.id)) { e.preventDefault(); e.stopImmediatePropagation(); subscribe(); return; }
        const isFile = el.matches("input[type=file], label") && (el.matches("input[type=file]") || el.querySelector("input[type=file]"));
        if (isFile || (BLOCK.test(txt) && !ALLOW.test(txt))) { e.preventDefault(); e.stopImmediatePropagation(); subscribe(); }
      };
      document.addEventListener("click", gate, true);
      document.addEventListener("change", (e) => { if (e.target.matches && e.target.matches("input[type=file]")) { e.target.value = ""; e.stopImmediatePropagation(); subscribe(); } }, true);
      ["dragover", "drop"].forEach((ev) => document.addEventListener(ev, (e) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); e.stopImmediatePropagation(); if (ev === "drop") subscribe(); } }, true));
      document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && /^[sop]$/i.test(e.key)) { e.preventDefault(); subscribe(); } }, true);
      // hide the tools' internal "offline / demo mode" notes — the banner explains sample mode
      const hideNotes = () => document.querySelectorAll("span, div, small, p, em, b").forEach((n) => {
        const t = (n.textContent || "").trim();
        if (t.length < 140 && /^(offline mode|demo mode)\b/i.test(t) && !n.closest(".kmr-demo")) n.style.display = "none";
      });
      const hs = document.createElement("style"); hs.textContent = ".cl-offline{display:none!important}"; document.head.append(hs);
      hideNotes(); new MutationObserver(hideNotes).observe(document.body, { childList: true, subtree: true });
      const b = document.createElement("div"); b.className = "kmr-demo";
      b.innerHTML = '<span>Sample data only — explore the sample; your own drawings, imports and exports need a subscription.</span><button type="button">Use my company\'s data</button>';
      b.querySelector("button").onclick = subscribe;
      document.body.prepend(b);
    }
    function subscribe() {
      if (document.querySelector(".kmr-veil")) return;
      {
        const v = document.createElement("div"); v.className = "kmr-veil";
        const buy = "/it/?buy=" + tool + (portal && portal.slug ? "&c=" + encodeURIComponent(portal.slug) : "") + "#pilot";
        v.innerHTML = '<div class="kmr-dlg"><h3>Subscription needed</h3><p>To work with your company\'s real data in this app, take a subscription. Your team gets its own secure workspace.</p><a class="go" href="' + buy + '">Buy subscription</a><button type="button">Keep exploring</button></div>';
        v.onclick = function (e) { if (e.target === v || e.target.tagName === "BUTTON") v.remove(); };
        document.body.append(v);
      }
    }
  });
})();
