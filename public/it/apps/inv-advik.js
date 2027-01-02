/* Sales Invoicing: ASN (Advance Shipping Notice) for Advik (supplierportal.advik.co.in). Both ways, on one screen:
   1) the app's robot (on the Console server) fills the Advik portal's "Create ASN Against PO" screen and saves it — with a dry-run check first;
   2) every field ready to copy by hand, in the portal's order, and the ASN number saved on the invoice.
   Uses the helpers of inv.html: esc, say, yes, call, dmy, xo, canEdit, isAdmin, load, byId, S, QP. */
window.ADVIK = (() => {
  const URL_ = 'https://supplierportal.advik.co.in/schedule/list';
  let D = null, inv = null, busy = false, note = '', last = null;
  const isAdvik = (i) => /\bADVIK\b/i.test(i.buyer_name || '');
  const packs = (p) => { const m = String(p || '').match(/\((\d+)\)/); return m ? +m[1] : ''; };
  const kind = (p) => { const s = String(p || '').toLowerCase(); return /tray/.test(s) ? 'Tray' : /troll/.test(s) ? 'Trolly' : /poly/.test(s) ? 'POLY BAG' : /pp\s*box/.test(s) ? 'PP BOX' : /wood/.test(s) ? 'WOODEN BOX' : /bundle/.test(s) ? 'BUNDLE' : /corrug|carton/.test(s) ? 'CORRUGATTED BOX' : /gunny/.test(s) ? 'Gunny Bag' : /bin/.test(s) ? 'Bin' : 'Tray'; };
  const veh = (i) => String(i.vehicle_no || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const mem = { get: (k) => { try { return localStorage.getItem('kmr-advik-' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem('kmr-advik-' + k, v); } catch (e) { /* not kept */ } } };
  const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const copy = async (t) => { try { await navigator.clipboard.writeText(String(t)); say('Copied: ' + t, 'ok'); } catch (e) { say('Could not copy. Select the text and copy it.'); } };
  const admin = () => !!(D && D.role === 'admin');
  const tok = async () => { try { const s = await QP.sb.auth.getSession(); return (s && s.data && s.data.session && s.data.session.access_token) || ''; } catch (e) { return ''; } };
  const post = async (body) => {
    const r = await fetch('/it/console/api/asn/advik', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await tok() }, body: JSON.stringify({ slug: QP.slug, ...body }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || (r.status === 504 ? 'The Advik portal took too long. Please try again.' : 'This could not be done now. Please try again.')); return j;
  };
  const box = () => document.getElementById('advbox');

  function loginPart() {
    const L = (D && D.logins) || [];
    const add = admin() ? `<div class="row" style="margin-top:6px"><input id="adv_em" placeholder="Advik portal login (e-mail or login ID)" style="width:260px" autocomplete="off"><input id="adv_pw" type="password" placeholder="Advik portal password" style="width:200px" autocomplete="new-password"><button class="btn o" data-adv="login" ${busy ? 'disabled' : ''}>Check and save login</button></div><p class="mut">The password is kept encrypted on the server and never shown again.</p>` : '';
    if (!L.length) return `<p><b>Robot:</b> no Advik portal login is saved yet.${admin() ? ' An administrator types it once here:' : ' Ask an administrator to save it.'}</p>${add}`;
    return `<div class="row"><label>Advik portal login <select id="adv_login" style="width:auto">${L.map((l) => `<option value="${l.id}">${esc(l.email)}${l.default ? ' (default)' : ''}</option>`).join('')}</select></label>
      ${admin() ? L.map((l) => `${l.default ? '' : `<button class="btn o sm" data-adv="def" data-id="${l.id}">Make ${esc(l.email)} default</button>`}<button class="btn o sm" data-adv="rm" data-id="${l.id}" style="color:#dc2626;border-color:#dc2626">Remove ${esc(l.email)}</button>`).join('') : ''}</div>
      ${admin() ? `<details><summary class="mut">Add another Advik login</summary>${add}</details>` : ''}`;
  }

  function draw() {
    const b = box(); if (!b || !inv) return; const i = inv, x = xo(i), v = veh(i), ls = (i.lines || []).filter((l) => Number(l.qty) > 0);
    const ewb = val('adv_ewb') || i.ewb_no || x.asn_ewb || x.advik_ewb || '', drv = val('adv_drv') || mem.get('driver-' + v);
    let sl = 0; const f = (lab, value) => `<tr><td>${++sl}</td><td>${lab}</td><td><b>${esc(value ?? '')}</b></td><td><button class="btn o sm" data-adv="copy" data-v="${esc(value ?? '')}">Copy</button></td></tr>`;
    const lines = ls.map((l, k) => { sl = 0; const p = last && last.plan ? last.plan.find((r) => r.sl === l.sl) : null, d = last && last.done ? last.done.find((r) => r.sl === l.sl) : null;
      return `<div class="box" style="margin:8px 0"><b>${ls.length > 1 ? `Line ${k + 1}: ` : ''}${esc(l.item_code || '')}</b> — ${esc(l.description || '')}
      ${p ? `<p class="note">${p.has ? `Already in the Advik portal: <b>${esc(p.has)}</b>` : p.why ? `<b style="color:#dc2626">${esc(p.why)}</b>` : `Goes to the Advik schedule PO ${esc(p.sched.po)} line ${esc(p.sched.line)} (open quantity ${esc(p.sched.open)}).`}</p>` : ''}
      ${d ? `<p class="note">${d.error ? `<b style="color:#dc2626">${esc(d.error)}</b>` : d.asn ? `<b style="color:#16a34a">ASN made: ${esc(d.asn)}</b>` : d.filled ? `<b style="color:#16a34a">Check OK — the Advik screen took every value (not saved):</b> ${esc(Object.entries(d.filled).filter(([a]) => a).map(([a, c]) => a + ' ' + c).join(' · '))}` : ''}</p>` : ''}
      <p class="mut">By hand: Advik portal → Schedule Dispatches → List → the row with PO ${esc(i.po_no || '')} and item ${esc(l.item_code || '')} → ASN, then:</p>
      <div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Advik portal field</th><th>Value from this invoice</th><th></th></tr></thead><tbody>
      ${f('E-Way Bill', ewb)}${f('Tax Invoice Number', i.inv_no)}${f('Tax Invoice Date', dmy(i.inv_date))}${f('Invoice Quantity', Number(l.qty))}
      ${f('Driver Name', drv)}${f('Vehicle Number', v)}${f('Packing Instruction', kind(l.packing || x.packages))}${f('Packing Instruction Quantity', packs(l.packing) || packs(x.packages))}${f('Invoice Value', Number(i.total).toFixed(2))}
      </tbody></table></div></div>`; }).join('');
    const can = canEdit() && D && (D.logins || []).length;
    b.innerHTML = `<h3>ASN (Advance Shipping Notice) for Advik</h3>
      ${x.asn_no ? `<p class="note"><b>ASN in the Advik portal: ${esc(x.asn_no)}</b>${x.asn_status ? ' · ' + esc(x.asn_status) : ''}</p>` : ''}
      ${loginPart()}
      <div class="row" style="margin-top:6px"><label>E-Way Bill (12 digits) <input id="adv_ewb" value="${esc(ewb)}" style="width:160px" inputmode="numeric"></label><label>Driver name <input id="adv_drv" value="${esc(drv)}" style="width:180px"></label><span class="mut">Vehicle ${esc(v || '— (not on the invoice)')}</span></div>
      ${!ewb ? '<p class="note" style="color:#B45309">This invoice has no e-way bill number in the app yet. Type it above (Advik needs it).</p>' : ''}
      ${can ? `<div class="row"><button class="btn o" data-adv="check" ${busy ? 'disabled' : ''}>1. Check the Advik screen (does not save)</button><button class="btn" data-adv="make" ${busy ? 'disabled' : ''}>2. Make the ASN in the Advik portal</button><button class="btn o" data-adv="sync" ${busy ? 'disabled' : ''}>Read ASN numbers from the Advik portal</button></div>` : ''}
      ${note ? `<p class="note">${note}</p>` : ''}
      ${lines}
      <div class="row"><a class="btn o" href="${URL_}" target="_blank" rel="noopener">Open the Advik portal</a>${canEdit() ? `<input id="adv_asn" placeholder="ASN number made by hand" value="${esc(x.asn_no || '')}" style="width:260px"><button class="btn o" data-adv="save">Save ASN number on this invoice</button>` : ''}</div>`;
  }

  async function show(i) { inv = i; last = null; note = ''; try { D = await call('kmr_asn_logins', { p_portal: 'advik' }); } catch (e) { D = { logins: [] }; } draw(); }
  async function run(act) {
    const ewb = val('adv_ewb').replace(/\D/g, ''), drv = val('adv_drv'); if (drv) mem.set('driver-' + veh(inv), drv);
    if (act !== 'sync') { if (!/^\d{12}$/.test(ewb)) return say('Please type the 12-digit e-way bill number.'); if (!drv) return say('Please type the driver name.'); }
    if (act === 'make' && !await yes(`Make the ASN for invoice ${inv.inv_no} in the Advik portal now? This is the real Advik portal: Advik will see it at once. E-way bill ${ewb}, vehicle ${veh(inv)}, driver ${drv}.`)) return;
    busy = true; note = act === 'sync' ? 'Reading the Advik portal… (about 20 seconds)' : 'The robot is working in the Advik portal… (about 30 seconds)'; draw();
    try {
      const r = await post({ act, inv: inv.id, ewb, driver: drv, login: val('adv_login') || undefined });
      if (act === 'sync') note = `<b style="color:#16a34a">Read ${r.seen} ASNs from the Advik portal; ${r.filled} invoice(s) updated.</b>`;
      else { last = r; const ok = (r.done || []).filter((d) => d.asn), bad = (r.done || []).filter((d) => d.error);
        note = act === 'check' ? (bad.length ? '<b style="color:#dc2626">The check found a problem (see the line below). Nothing was saved.</b>' : (r.done || []).length ? '<b style="color:#16a34a">Check OK. Nothing was saved. Press 2 to make the ASN.</b>' : 'Nothing to check: see the lines below.')
          : ok.length ? `<b style="color:#16a34a">ASN made: ${ok.map((d) => esc(d.asn)).join(', ')}</b>` : bad.length ? '<b style="color:#dc2626">ASN not made (see the line below).</b>' : 'Nothing was made: see the lines below.';
        if (ok.length) say('ASN made in the Advik portal: ' + ok.map((d) => d.asn).join(', '), 'ok'); }
      if (act !== 'check') { await load(true); const j = byId(inv.id); if (j) inv = j; }
    } catch (e) { note = `<b style="color:#dc2626">${esc(e.message)}</b>`; }
    busy = false; draw();
  }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-adv]'); if (!t || !box() || !box().contains(t) || !inv) return; const a = t.dataset.adv;
    try {
      if (a === 'copy') return copy(t.dataset.v || '');
      if (a === 'check' || a === 'make' || a === 'sync') return run(a);
      if (a === 'login') { const em = val('adv_em'), pw = (document.getElementById('adv_pw') || {}).value || ''; if (!em || !pw) return say('Please type the Advik portal login and password.');
        busy = true; note = 'Checking the login with the Advik portal… (about 20 seconds)'; draw();
        try { const r = await post({ act: 'login', email: em, password: pw }); D = await call('kmr_asn_logins', { p_portal: 'advik' }); note = `<b style="color:#16a34a">Login saved${r.vendor ? ' — ' + esc(r.vendor) : ''}${r.code ? ' (vendor code ' + esc(r.code) + ')' : ''}.</b>`; } catch (x) { note = `<b style="color:#dc2626">${esc(x.message)}</b>`; }
        busy = false; return draw(); }
      if (a === 'def') { await call('kmr_asn_login_default', { p_id: +t.dataset.id }); D = await call('kmr_asn_logins', { p_portal: 'advik' }); return draw(); }
      if (a === 'rm') { const l = (D.logins || []).find((x) => String(x.id) === t.dataset.id); if (!l) return;
        if (!await yes(`Remove the Advik portal login ${l.email}?`)) return; if (!await yes(`Please confirm again: remove ${l.email}? ASNs already made stay as they are.`)) return;
        await call('kmr_asn_login_remove', { p_id: +t.dataset.id }); D = await call('kmr_asn_logins', { p_portal: 'advik' }); note = 'Login removed.'; return draw(); }
      if (a === 'save') { const s = val('adv_asn'); if (!/^\d{10,40}$/.test(s)) return say('Please paste the ASN number from the Advik portal (digits only).');
        await call('kmr_inv_extra_save', { p_id: inv.id, p_extra: { asn_no: s, asn_status: 'Made in the Advik portal', asn_from: 'Advik portal' } }); await load(true); say('ASN number saved on invoice ' + inv.inv_no, 'ok'); const j = byId(inv.id); if (j) inv = j; return draw(); }
    } catch (x) { busy = false; say(x.message); }
  });
  return { isAdvik, show };
})();
