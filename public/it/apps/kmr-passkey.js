/* Fingerprint / Face ID sign-in for KMR Apps (passkeys, WebAuthn - Web Authentication).
   • turn on: after signing in with the password, the phone makes a key that only its fingerprint or Face ID can use; only the public key goes to KMR
   • sign in: the phone asks for the fingerprint / Face ID, KMR checks the signed answer and opens a normal session
   This phone remembers which login it is for (kmr-passkey in this browser); removing it here does not remove other phones. */
(function () {
  "use strict";
  const API = "/it/console/api/auth/passkey/";
  const KEY = "kmr-passkey";
  let lib = null;
  const load = async () => lib || (lib = await import("https://cdn.jsdelivr.net/npm/@simplewebauthn/browser@13.3.0/+esm"));
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  const post = async (path, body, token) => {
    const r = await fetch(API + path, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, token ? { authorization: "Bearer " + token } : {}), body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || "Fingerprint / Face ID did not work. Use your password."); return j;
  };
  const nice = (e) => (e && /NotAllowed|cancel|abort|timed out/i.test(e.name + " " + e.message) ? "Cancelled. Try again, or sign in with your password." : (e && e.message) || "Fingerprint / Face ID did not work.");
  const device = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? ((u.match(/Android[^;]*;\s*([^;)]+)/) || [])[1] || "Android phone").trim() : /Windows/.test(u) ? "Windows PC" : /Mac/.test(u) ? "Mac" : "This device"; };
  window.KMRPasskey = {
    /** can this phone / computer use fingerprint or Face ID at all? */
    async available() { try { return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())); } catch (e) { return false; } },
    /** the login this phone has fingerprint / Face ID for, or null */
    saved,
    /** turn it on for the signed-in person (sb = the Supabase client) */
    async enable(sb) {
      const s = (await sb.auth.getSession()).data.session; if (!s) throw new Error("Please sign in first.");
      const L = await load(), o = await post("register", { step: "options" }, s.access_token);
      let att; try { att = await L.startRegistration({ optionsJSON: o.options }); } catch (e) { throw new Error(nice(e)); }
      const v = await post("register", { step: "verify", id: o.id, response: att, device: device() }, s.access_token);
      const em = String(s.user.email || ""), login = /@u\.kmr-groups\.com$/.test(em) ? em.split("@")[0] : em;
      localStorage.setItem(KEY, JSON.stringify({ cred: v.cred_id, login, at: new Date().toISOString() }));
      return login;
    },
    /** sign in with fingerprint / Face ID; resolves when the session is open */
    async signIn(sb) {
      const p = saved(), L = await load(), o = await post("login", { step: "options", cred: p && p.cred });
      let as; try { as = await L.startAuthentication({ optionsJSON: o.options }); } catch (e) { throw new Error(nice(e)); }
      let v; try { v = await post("login", { step: "verify", id: o.id, response: as }); } catch (e) { if (/not set up/i.test(e.message)) localStorage.removeItem(KEY); throw e; }
      const { error } = await sb.auth.verifyOtp({ token_hash: v.token_hash, type: "email" });
      if (error) throw new Error("Could not sign you in: " + error.message);
      return v.email;
    },
    /** forget it on this phone (the key stays listed until removed) */
    forget() { localStorage.removeItem(KEY); },
  };
})();
