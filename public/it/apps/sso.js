/* KMR single sign-in for the tools. There is no separate tool login: the customer signs in once on their
   KMR Apps page (www.kmr-groups.com/it/app/<customer>) and every tool uses that same session.
   Loaded first on every tool page. */
(function () {
  "use strict";
  var q = location.search;
  var demo = /[?&]demo=1(&|$)/.test(q), direct = /[?&]direct=1(&|$)/.test(q), fromPortal = /[?&]kmr=1(&|$)/.test(q);
  var tool = /balloon/.test(location.pathname) ? "balloon" : /pd\.html/.test(location.pathname) ? "pd" : /capacity/.test(location.pathname) ? "capacity" : /sales\.html/.test(location.pathname) ? "sales" : /calibration/.test(location.pathname) ? "calib" : /apqp\.html/.test(location.pathname) ? "apqp" : /ppap\.html/.test(location.pathname) ? "ppap" : /jobwork\.html/.test(location.pathname) ? "jwk" : /idle\.html/.test(location.pathname) ? "idl" : /cell-layout\.html/.test(location.pathname) ? "lay" : /rejection\.html/.test(location.pathname) ? "rej" :/rmp\.html|rmstock\.html/.test(location.pathname) ? "rmp" : /mmd\.html/.test(location.pathname) ? "mmd" : /mnt\.html/.test(location.pathname) ? "mnt" : /tlp\.html/.test(location.pathname) ? "tlp" : /csp\.html/.test(location.pathname) ? "csp" : /mom\.html/.test(location.pathname) ? "mom" : /cad\.html/.test(location.pathname) ? "cad" : /\/m\.html$/.test(location.pathname) ? "mobile" : /hrm(-shift)?\.html|review\.html/.test(location.pathname) ? "hrms" : /tasks\.html/.test(location.pathname) ? "tsk" : /msa\.html/.test(location.pathname) ? "msa" : /spc\.html/.test(location.pathname) ? "spc" : /crm\.html/.test(location.pathname) ? "crm" : /d8\.html/.test(location.pathname) ? "d8" : /qms\.html/.test(location.pathname) ? "qms" : /aud\.html/.test(location.pathname) ? "aud" : /office\.html/.test(location.pathname) ? "off" : "tool";
  function portal() { var p = null; try { p = JSON.parse(localStorage.getItem("kmr-portal") || "null"); } catch (e) {} return p; }
  function portalUrl() { var p = portal(), co = (q.match(/[?&]co=([a-z0-9-]{2,61})/i) || [])[1], s = co || (p && p.slug);   // the company in the address first (a link shared for one company), else the last one used
    // come back to this exact screen after signing in (e.g. a gauge opened from its QR label)
    var ret = location.pathname + location.search.replace(/([?&])(kmr|demo|direct)=1(&|$)/g, "$1").replace(/[?&]$/, "") + location.hash;
    try { sessionStorage.setItem("kmr-return-" + tool, ret); } catch (e) {}
    // the address itself also carries the screen to come back to, so it still works when the sign-in opens in another tab or window
    return (s ? "/it/app/" + encodeURIComponent(s) : "/it/apps.html") + "?open=" + tool + "&ret=" + encodeURIComponent(ret); }
  function hasSession() {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (/^sb-.+-auth-token$/.test(k)) { try { var v = JSON.parse(localStorage.getItem(k)); if (v && (v.refresh_token || (v.currentSession && v.currentSession.refresh_token))) return true; } catch (e) {} }
    }
    return false;
  }
  window.KMR_SSO = {
    active: !demo && !direct,
    /** Called instead of the tool's own login screen */
    toPortal: function (msg, opt) {
      // an expired / invalid sign-in always goes to the KMR Apps sign-in (then straight back here)
      if (opt && opt.signin) {
        for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k); }
        location.replace(portalUrl()); return;
      }
      if (fromPortal && !(opt && opt.noJoin) && !sessionStorage.getItem("kmr-join-" + tool)) {
        // self-repair: the customer's contact / administrators get access to a bought tool on first open
        sessionStorage.setItem("kmr-join-" + tool, "1");
        var pp = portal(), C = window.COMPANY_CONFIG || {};
        if (pp && pp.slug && window.supabase && C.supabaseUrl) {
          var sbj = window.KMR_SB || (window.KMR_SB = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey));
          sbj.rpc("kmr_portal_join", { p_slug: pp.slug, p_product: tool }).then(function (r) {
            if (!r.error) location.reload(); else window.KMR_SSO.toPortal(r.error.message, { noJoin: true });
          }, function () { window.KMR_SSO.toPortal(msg, { noJoin: true }); });
          return;
        }
      }
      if (fromPortal) {                       // came from the portal and still not signed in: explain, don't bounce back
        var p = portal();
        var v = document.createElement("div");
        v.setAttribute("style", "position:fixed;inset:0;z-index:9500;display:grid;place-items:center;background:rgba(10,7,32,.6);padding:20px;font:15px/1.5 Segoe UI,Arial,sans-serif");
        v.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:430px;padding:26px;border-top:4px solid #7C3AED;color:#16233A"><h3 style="margin:0 0 8px;font-size:21px">Can\'t open this app</h3><p style="color:#5E6B7E;margin:0 0 18px">' +
          (msg ? String(msg).replace(/[<>&]/g, "") + " " : "") + 'Please ask your company\'s administrator to give you access under KMR Apps › Administration.</p><a href="' +
          (p && p.slug ? "/it/app/" + encodeURIComponent(p.slug) : "/it/apps.html") + '" style="display:inline-block;border-radius:12px;padding:11px 18px;font-weight:700;color:#fff;text-decoration:none;background:linear-gradient(90deg,#7C3AED,#DB2777)">← Back to KMR Apps</a></div>';
        (document.body || document.documentElement).append(v);
        return;
      }
      location.replace(portalUrl());
    },
  };
  // Not signed in at all → straight to the KMR Apps sign-in (then back to this tool)
  if (window.KMR_SSO.active && !hasSession() && !fromPortal) location.replace(portalUrl());

  /* Every screen of every app: who is signed in and "Sign out", always in the top right corner (same look everywhere). */
  function session() {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (/^sb-.+-auth-token$/.test(k)) { try { var v = JSON.parse(localStorage.getItem(k)); var u = v && (v.user || (v.currentSession && v.currentSession.user)); if (u && u.email) return { email: u.email, token: v.access_token || (v.currentSession && v.currentSession.access_token) }; } catch (e) {} }
    }
    return null;
  }
  window.KMR_SSO.signOut = function () {
    var ss = session(), C = window.COMPANY_CONFIG || {};
    try { if (ss && ss.token && C.supabaseUrl && C.supabaseAnonKey) fetch(C.supabaseUrl + "/auth/v1/logout", { method: "POST", headers: { apikey: C.supabaseAnonKey, Authorization: "Bearer " + ss.token }, keepalive: true }); } catch (e) {}
    for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k); }
    try { for (var j = sessionStorage.length - 1; j >= 0; j--) { var sk = sessionStorage.key(j); if (/^kmr-/.test(sk)) sessionStorage.removeItem(sk); } } catch (e) {}
    var p = portal(), co = (q.match(/[?&]co=([a-z0-9-]{2,61})/i) || [])[1] || (p && p.slug);
    // phone: after signing in again, come back to the KMR Mobile buttons screen; desktop: the KMR Apps page
    var ret = isMob() && co ? "?ret=" + encodeURIComponent("/it/m.html?co=" + co) : "";
    location.replace(co ? "/it/app/" + encodeURIComponent(co) + ret : "/it/apps.html");
  };
  function isMob() { return !!(window.matchMedia && matchMedia("(max-width: 820px)").matches); }
  function whoBox() {
    if (demo || document.getElementById("kmrWho")) return;
    var ss = session(); if (!ss) return;
    if ([].some.call(document.querySelectorAll("button,a"), function (b) { return /^\s*(sign|log)\s*out\s*$/i.test(b.textContent || "") && b.id !== "kmrOut"; })) return;   // the app already has its own
    if (!document.getElementById("kmrWhoCss")) {
      var st = document.createElement("style"); st.id = "kmrWhoCss";
      st.textContent = ".kmr-who{display:inline-flex;align-items:center;gap:8px;margin-left:10px;font:600 12px/1.2 'Segoe UI',system-ui,Arial,sans-serif;white-space:nowrap;flex:none}" +
        ".kmr-who .kw-u{display:inline-flex;align-items:center;gap:5px;max-width:240px;overflow:hidden;text-overflow:ellipsis;opacity:.95}" +
        ".kmr-who .kw-u i{font-style:normal;width:22px;height:22px;border-radius:50%;display:inline-grid;place-items:center;background:#fff;color:#0c1a3a;font-weight:800;font-size:11px;flex:none}" +
        ".kmr-who button{font:700 12px 'Segoe UI',system-ui,Arial,sans-serif;border:1px solid currentColor;background:transparent;color:inherit;border-radius:8px;padding:4px 9px;cursor:pointer}" +
        ".kmr-who.fixed{position:fixed;top:8px;right:10px;z-index:9000;background:#0c1a3a;color:#fff;padding:5px 8px;border-radius:10px;box-shadow:0 2px 8px #0003}" +
        ".kmr-who.mob{display:flex;width:100%;margin:0;padding:7px 12px;background:#0c1a3a;color:#fff;font-size:13px;border-bottom:1px solid #ffffff26;box-sizing:border-box}" +
        ".kmr-who.mob .kw-home{color:#fff;text-decoration:none;font-weight:800;border:1px solid #ffffff66;border-radius:8px;padding:5px 10px;background:#ffffff14}" +
        ".kmr-who.mob .kw-t{max-width:150px;overflow:hidden;text-overflow:ellipsis}.kmr-who.mob button{padding:5px 10px;font-size:13px}" +
        "@media (max-width:380px){.kmr-who.mob .kw-t{display:none}}@media print{.kmr-who{display:none!important}}";
      document.head.append(st);
    }
    var box = document.createElement("span"); box.className = "kmr-who"; box.id = "kmrWho";
    var em = String(ss.email).replace(/[<>&"]/g, ""), pp = portal(), co = (q.match(/[?&]co=([a-z0-9-]{2,61})/i) || [])[1] || (pp && pp.slug) || "";
    var onHome = /\/m\.html$/.test(location.pathname);
    box.innerHTML = (isMob() ? (onHome ? '<span class="kw-h" style="opacity:.85">KMR Mobile</span>' : '<a class="kw-home" href="/it/m.html' + (co ? "?co=" + encodeURIComponent(co) : "") + '">← Mobile home</a>') + '<span style="flex:1"></span>' : "") +
      '<span class="kw-u" title="Signed in as ' + em + '"><i>' + em.charAt(0).toUpperCase() + '</i><span class="kw-t">' + em + '</span></span><button type="button" id="kmrOut" title="Sign out of all KMR apps">Sign out</button>';
    box.querySelector("#kmrOut").onclick = function () { if (confirm("Sign out " + ss.email + " from all KMR apps?")) window.KMR_SSO.signOut(); };
    if (isMob()) { box.classList.add("mob"); document.body.insertBefore(box, document.body.firstChild);
      ["kmhome", "home"].forEach(function (id) { var x = document.getElementById(id); if (x) x.style.display = "none"; });   // the strip already has the way back
      return; }
    var role = document.getElementById("role"), top = (role && role.closest("header")) || document.querySelector("header");
    if (top && role && role.parentNode === top) { if (role.nextSibling) top.insertBefore(box, role.nextSibling); else top.append(box); }
    else if (top) top.append(box);
    else { box.classList.add("fixed"); document.body.append(box); }
  }
  if (!demo) { document.addEventListener("DOMContentLoaded", function () { whoBox(); setTimeout(whoBox, 2500); }); }
})();
