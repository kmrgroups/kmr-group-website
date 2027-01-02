/* Sales Invoicing: ASN (Advance Shipping Notice) in the customer's portal, on the invoice itself. First portal: SEG Automotive.
   Uses the helpers of inv.html: $, esc, call, say, yes, S, byId, dmy, canEdit, isAdmin, invPdf. Everything on one screen, no pop-up windows. */
window.ASN = (() => {
  let D = null, P = null, inv = null, busy = false;
  const V = { seg: null, invoice: null }, pick = { login: '', veh: 'seg', invKind: 'app', lines: {} };
  const isSeg = (i) => /\bSEG\s+AUTOMOTIVE\b/i.test(i.buyer_name || '');
  const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const at = (t) => t ? new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '';
  const tok = async () => { try { const s = await QP.sb.auth.getSession(); return (s && s.data && s.data.session && s.data.session.access_token) || ''; } catch (e) { return ''; } };
  const post = async (body, files) => {
    let opt; if (files) { const f = new FormData(); f.append('json', JSON.stringify({ slug: QP.slug, ...body })); for (const [k, v] of Object.entries(files)) if (v) f.append(k, v, v.name || k + '.pdf'); opt = { method: 'POST', headers: { Authorization: 'Bearer ' + await tok() }, body: f }; }
    else opt = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await tok() }, body: JSON.stringify({ slug: QP.slug, ...body }) };
    const r = await fetch('/it/console/api/asn', opt); const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || (r.status === 413 ? 'The files are too big. Please scan at a lower resolution (under 3 MB in all).' : 'This could not be done now. Please try again.')); return j;
  };
  const box = () => document.getElementById('asnbox');
  const radio = (name, v, cur, label) => `<label style="display:inline-flex;gap:6px;align-items:center;margin-right:14px;font-weight:400"><input type="radio" name="${name}" value="${v}" ${cur === v ? 'checked' : ''} style="width:auto">${label}</label>`;
  const stat = (d) => d.status === 'shipped' ? '<span class="cp cg">Shipped</span>' : d.status === 'made' ? '<span class="cp ca">Made (vehicle details missing)</span>' : '<span class="cp cr">Not made</span>';

  function logins() {
    const L = D.logins || [];
    const sel = L.length ? `<select id="asn_login" style="min-width:260px">${L.map((l) => `<option value="${l.id}" ${String(pick.login || (L.find((x) => x.default) || L[0]).id) === String(l.id) ? 'selected' : ''}>${esc(l.email)}${l.default ? ' (default)' : ''}</option>`).join('')}</select>` : '<span class="mut">No SEG portal login saved yet.</span>';
    const adm = isAdmin() ? `<details ${L.length ? '' : 'open'} style="margin-top:6px"><summary>SEG portal logins (administrator)</summary>
      ${L.length ? `<div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>E-mail</th><th>Supplier</th><th>Last worked</th><th></th></tr></thead><tbody>${L.map((l, k) => `<tr><td>${k + 1}</td><td>${esc(l.email)}${l.default ? ' <b>(default)</b>' : ''}</td><td>${esc([l.vendor, l.code].filter(Boolean).join(' · '))}</td><td>${at(l.last_ok)}</td><td>${l.default ? '' : `<button class="btn o sm" data-asn="def" data-id="${l.id}">Make default</button>`} <button class="btn o sm" data-asn="rm" data-id="${l.id}" style="color:#dc2626;border-color:#dc2626">Remove</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="note">Type the SEG portal e-mail and password. The app signs in once to check it, then keeps the password locked (encrypted). It is never shown again.</p>
      <div class="row"><input id="asn_em" type="email" placeholder="SEG portal e-mail" style="width:240px" autocomplete="off"><input id="asn_pw" type="password" placeholder="SEG portal password" style="width:200px" autocomplete="new-password"><button class="btn" data-asn="save">Check and save login</button></div></details>` : '';
    return `<div><label>Login used for this ASN</label>${sel}</div>${adm}`;
  }

  function lineBlock(l) {
    const o = pick.lines[l.sl] || (pick.lines[l.sl] = { cert: 'attach', rm: 'saved', rows: null, lot: '', heat: '' });
    const part = (D.parts || []).find((p) => p.item === l.item);
    if (!o.rows) o.rows = (part && part.rows && part.rows.length ? part.rows : [{ c: '', s: '', m: '' }]).map((r) => ({ c: r.c || '', s: r.s || '', m: r.m || '', o: '', r: 'OK' }));
    if (o.rm === 'saved' && !(part && part.rm)) o.rm = 'attach';
    const app = o.cert === 'app';
    return `<div class="box" style="margin:8px 0"><b>Line ${l.sl}: ${esc(l.item)}</b> — ${esc(l.desc)} · ${esc(l.qty)} ${esc(l.uom)}
      <div style="margin-top:6px"><label>RMTC (Raw Material Test Certificate) &amp; Inspection Report</label>${radio('asn_c_' + l.sl, 'attach', o.cert, 'Attach the scanned PDF')}${radio('asn_c_' + l.sl, 'app', o.cert, 'App makes it')}</div>
      ${!app ? `<div class="row"><input type="file" accept="application/pdf" id="asn_cf_${l.sl}"><span class="mut">PDF only</span></div>` : `
      <div class="row"><div><label style="display:block">Lot / batch no.</label><input id="asn_lot_${l.sl}" value="${esc(o.lot)}" style="width:140px"></div><div><label style="display:block">Raw material heat / lot no.</label><input id="asn_heat_${l.sl}" value="${esc(o.heat)}" style="width:160px"></div></div>
      <div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Characteristic</th><th>Specification</th><th>Method / gauge</th><th>Observed value(s)</th><th>Result</th><th></th></tr></thead><tbody>
      ${o.rows.map((r, k) => `<tr><td>${k + 1}</td>${['c', 's', 'm', 'o'].map((f) => `<td><input data-ir="${l.sl}" data-k="${k}" data-f="${f}" value="${esc(r[f])}" ${f === 'o' ? 'placeholder="e.g. 16.998, 17.002"' : ''}></td>`).join('')}<td><select data-ir="${l.sl}" data-k="${k}" data-f="r"><option ${r.r === 'OK' ? 'selected' : ''}>OK</option><option ${r.r === 'NOT OK' ? 'selected' : ''}>NOT OK</option></select></td><td><button class="btn o sm" data-asn="rowdel" data-sl="${l.sl}" data-k="${k}" title="Remove this row">✕</button></td></tr>`).join('')}
      </tbody></table></div><div class="row"><button class="btn o sm" data-asn="rowadd" data-sl="${l.sl}">+ Add row</button><span class="mut">The rows are remembered for this part; only the observed values change each time.</span></div>
      <div style="margin-top:6px"><label>Raw material test certificate from the material supplier</label>${part && part.rm ? radio('asn_r_' + l.sl, 'saved', o.rm, `Use the saved one (${esc(part.rm)}, ${at(part.rm_at)})`) : ''}${radio('asn_r_' + l.sl, 'attach', o.rm, 'Attach a new PDF')}${radio('asn_r_' + l.sl, 'none', o.rm, 'None')}</div>
      ${o.rm === 'attach' ? `<div class="row"><input type="file" accept="application/pdf" id="asn_rf_${l.sl}"><span class="mut">Kept for this part for the next ASNs</span></div>` : ''}`}</div>`;
  }

  function planTable() {
    if (!P) return '';
    const bad = P.lines.filter((l) => !l.has && !l.demand), mism = P.lines.some((l) => l.demand && l.packing && l.packets && l.packing !== l.packets);
    const rows = P.lines.map((l, k) => `<tr><td>${k + 1}</td><td><b>${esc(l.item)}</b><br><span class="mut">${esc(l.desc)}</span></td><td class="n">${esc(l.qty)}</td><td>${l.has ? `<b>ASN already made: ${esc(l.has)}</b>` : l.demand ? `PO ${esc(l.demand.po)} / line ${esc(l.demand.line)}<br><span class="mut">Plan date ${esc(l.demand.date)} · balance ${esc(l.demand.balance)} of ${esc(l.demand.schedule)}</span>` : `<span style="color:#dc2626">${esc(l.why || 'No SEG schedule')}</span>`}</td>
      <td>${l.demand ? `${esc(l.packets)} × ${esc(l.pkg)}${l.unit ? `<br><span class="mut">${esc(l.unit)} per packet</span>` : ''}${l.packing && l.packets && l.packing !== l.packets ? `<br><b style="color:#B45309">Invoice says ${esc(l.packing)}</b>` : ''}` : ''}</td><td class="n">${l.demand ? esc(l.weight) + ' kg' : ''}</td><td>${l.demand ? esc(l.demand.plant) + ' / ' + esc(l.demand.unloading) : ''}</td></tr>`).join('');
    const todo = P.lines.filter((l) => !l.has && l.demand);
    const v = V[pick.veh] || {}, vf = (k, lab, w, ph) => `<div><label style="display:block">${lab}</label><input id="asn_v_${k}" value="${esc(v[k] || '')}" style="width:${w}px" placeholder="${ph || ''}"></div>`;
    return `<div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Part</th><th class="n">Qty</th><th>SEG schedule used</th><th>Packets (SEG count)</th><th class="n">Weight</th><th>Plant / unloading point</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${bad.length ? '<p class="note" style="color:#dc2626">The lines in red cannot get an ASN now. Check the PO number on the invoice or the SEG schedule.</p>' : ''}
      ${todo.length && canEdit() ? `${todo.map(lineBlock).join('')}
      <div class="box" style="margin:8px 0"><label>Invoice PDF sent to SEG</label>${radio('asn_ik', 'app', pick.invKind, 'App makes it from this invoice (Original copy' + (inv.irn ? ' + e-invoice' : '') + ')')}${radio('asn_ik', 'attach', pick.invKind, 'Attach a PDF')}
        ${pick.invKind === 'attach' ? '<div class="row"><input type="file" accept="application/pdf" id="asn_if"></div>' : ''}</div>
      <div class="box" style="margin:8px 0"><label>Vehicle details</label>${radio('asn_vk', 'seg', pick.veh, 'SEG pick-up vehicle (as in the last ASN)')}${radio('asn_vk', 'invoice', pick.veh, 'Vehicle on this invoice')}
        <div class="row">${vf('transporterName', 'Transporter name', 190)}${vf('transporterType', 'Transporter type', 110, 'e.g. CPC')}${vf('vehicleNamePlate', 'Vehicle no.', 130)}${vf('phoneNumber', 'Driver phone (10 digits)', 150)}${vf('lrDocketNo', 'LR (Lorry Receipt) docket no.', 150, 'na if none')}</div></div>
      ${mism ? '<p class="note"><label style="display:inline-flex;gap:6px;font-weight:400"><input type="checkbox" id="asn_pok" style="width:auto"> Packets checked: send the SEG packet count</label></p>' : ''}
      <div class="row"><button class="btn" data-asn="make" style="background:#16a34a">Make ASN in the SEG portal (${todo.length} line${todo.length > 1 ? 's' : ''})</button><button class="btn o" data-asn="check">Check again</button></div>` : todo.length ? '' : '<div class="row"><button class="btn o" data-asn="check">Check again</button></div>'}`;
  }

  function draw(msg) {
    const b = box(); if (!b || !D) return; const docs = D.docs || [];
    b.innerHTML = `<h3>ASN (Advance Shipping Notice) in the SEG portal</h3>
      ${docs.length ? `<div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Part</th><th>ASN no.</th><th class="n">Qty</th><th>Packets</th><th>Status</th><th>When / by</th><th>Note</th></tr></thead><tbody>${docs.map((d, k) => `<tr><td>${k + 1}</td><td>${esc(d.item_code || '')}</td><td><b>${esc(d.asn_code || '—')}</b></td><td class="n">${esc(d.qty || '')}</td><td>${esc(d.packets || '')} ${esc(d.package_type || '')}</td><td>${stat(d)}</td><td>${at(d.at)}<br><span class="mut">${esc(d.by_user || '')} · ${esc(d.login_email || '')}</span></td><td>${esc(d.msg || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${!docs.length && (inv.extra || {}).asn_no ? `<p class="note"><b>ASN in the SEG portal: ${esc(inv.extra.asn_no)}</b>${inv.extra.asn_status ? ' · ' + esc(String(inv.extra.asn_status).replace(/_/g, ' ')) : ''}${inv.extra.asn_grn ? ' · SEG GRN (Goods Receipt Note) ' + esc(inv.extra.asn_grn) : ''}</p>` : ''}${logins()}${msg ? `<p class="note">${msg}</p>` : ''}
      ${(D.logins || []).length ? (P ? planTable() : `<div class="row"><button class="btn" data-asn="check">${busy ? 'Checking with SEG…' : 'Check with SEG'}</button><span class="mut">Shows the SEG schedule, packets and weight for this invoice. Nothing is sent.</span></div>`) : ''}`;
  }

  async function check() {
    if (busy) return; busy = true; P = null; draw('Checking with the SEG portal…');
    try { P = await post({ act: 'prepare', inv: inv.id, login: val('asn_login') || pick.login });
      V.seg = P.vehicles.seg || { transporterName: '', transporterType: 'CPC', vehicleNamePlate: '', phoneNumber: '', lrDocketNo: 'na' }; V.invoice = P.vehicles.invoice;
      if (!V.invoice.transporterType) V.invoice.transporterType = V.seg.transporterType || ''; if (!V.invoice.phoneNumber) V.invoice.phoneNumber = ''; busy = false; draw(); }
    catch (e) { busy = false; draw(`<b style="color:#dc2626">${esc(e.message)}</b>`); }
  }
  const keepVeh = () => { const v = V[pick.veh]; if (!v) return; for (const k of ['transporterName', 'transporterType', 'vehicleNamePlate', 'phoneNumber', 'lrDocketNo']) { const e = document.getElementById('asn_v_' + k); if (e) v[k] = e.value.trim(); } };
  const keepLines = () => { for (const [sl, o] of Object.entries(pick.lines)) { const a = document.getElementById('asn_lot_' + sl), h = document.getElementById('asn_heat_' + sl); if (a) o.lot = a.value.trim(); if (h) o.heat = h.value.trim(); } };
  const fileOf = (id) => { const e = document.getElementById(id); return e && e.files && e.files[0] || null; };

  async function make() {
    keepVeh(); keepLines(); const todo = P.lines.filter((l) => !l.has && l.demand), v = V[pick.veh], files = {}, lines = {};
    if (!v || !v.transporterName || !v.transporterType || !v.vehicleNamePlate || !/^\d{10}$/.test(v.phoneNumber || '') || !v.lrDocketNo) return say('Please fill all vehicle details (phone: 10 digits; LR docket: "na" if none).');
    for (const l of todo) { const o = pick.lines[l.sl];
      if (o.cert === 'attach') { const f = fileOf('asn_cf_' + l.sl); if (!f) return say(`Please attach the test certificate PDF for line ${l.sl}.`); files['cert_' + l.sl] = f; }
      else { if (o.rows.some((r) => (r.c || r.s) && !String(r.o || '').trim())) return say(`Please fill the observed value in every inspection row of line ${l.sl}.`); if (!o.rows.some((r) => r.c)) return say(`Please fill at least one inspection row for line ${l.sl}.`);
        if (o.rm === 'attach') { const f = fileOf('asn_rf_' + l.sl); if (!f) return say(`Please attach the raw material test certificate PDF for line ${l.sl}, or choose "None".`); files['rm_' + l.sl] = f; } }
      lines[l.sl] = { cert: o.cert, rows: o.rows.filter((r) => r.c || r.o), lot: o.lot, heat: o.heat, rm: o.rm }; }
    if (pick.invKind === 'attach') { const f = fileOf('asn_if'); if (!f) return say('Please attach the invoice PDF.'); files.invoice = f; }
    const size = Object.values(files).reduce((a, f) => a + f.size, 0); if (size > 3.2e6) return say('The attached files are too big (over 3 MB). Please scan at a lower resolution.');
    if (!await yes(`Make the ASN for invoice ${inv.inv_no} in the SEG portal now? This is the real SEG portal: SEG will see it at once. Vehicle ${v.vehicleNamePlate}.`)) return;
    busy = true; draw('Making the ASN in the SEG portal… please wait.');
    try {
      if (!files.invoice) { const b = await invPdf(inv.id); files.invoice = new File([b], `invoice-${inv.inv_no}.pdf`, { type: 'application/pdf' }); }
      if (Object.values(files).reduce((a, f) => a + f.size, 0) > 4.2e6) throw new Error('The files are too big to send together. Please attach smaller scans.');
      const r = await post({ act: 'make', inv: inv.id, login: val('asn_login') || pick.login, vehicle: v, lines, invoice_kind: pick.invKind, packets_ok: !!(document.getElementById('asn_pok') || {}).checked }, files);
      D = await call('kmr_asn_load', { p_inv: inv.id }); P = null; busy = false;
      const ok = r.lines.filter((x) => x.asn && !x.error), bad = r.lines.filter((x) => x.error);
      draw((ok.length ? `<b style="color:#16a34a">ASN made: ${ok.map((x) => esc(x.asn)).join(', ')}</b><br>` : '') + bad.map((x) => `<b style="color:#dc2626">Line ${x.sl} (${esc(x.item)}): ${esc(x.error)}</b>`).join('<br>'));
      if (ok.length) say('ASN made in the SEG portal: ' + ok.map((x) => x.asn).join(', '), 'ok'); if (typeof load === 'function') load(true);
    } catch (e) { busy = false; draw(`<b style="color:#dc2626">${esc(e.message)}</b>`); } finally { busy = false; }
  }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-asn]'); if (!t || !box() || !box().contains(t)) return; const a = t.dataset.asn;
    try {
      if (a === 'check') { pick.login = val('asn_login') || pick.login; return check(); }
      if (a === 'make') return make();
      if (a === 'save') { const em = val('asn_em'), pw = (document.getElementById('asn_pw') || {}).value || ''; if (!em || !pw) return say('Please type the SEG portal e-mail and password.'); t.disabled = true; t.textContent = 'Checking with SEG…';
        try { const r = await post({ act: 'login', email: em, password: pw }); D = await call('kmr_asn_load', { p_inv: inv.id }); pick.login = String(r.id); draw(`<b style="color:#16a34a">Login saved${r.vendor ? ' — ' + esc(r.vendor) + (r.code ? ' (' + esc(r.code) + ')' : '') : ''}.</b>`); } catch (x) { t.disabled = false; t.textContent = 'Check and save login'; say(x.message); } return; }
      if (a === 'def') { await call('kmr_asn_login_default', { p_id: +t.dataset.id }); D = await call('kmr_asn_load', { p_inv: inv.id }); pick.login = t.dataset.id; return draw(); }
      if (a === 'rm') { const l = (D.logins || []).find((x) => String(x.id) === t.dataset.id); if (!l) return;
        if (!await yes(`Remove the SEG portal login ${l.email}?`)) return; if (!await yes(`Please confirm again: remove ${l.email}? ASNs already made stay as they are.`)) return;
        await call('kmr_asn_login_remove', { p_id: +t.dataset.id }); D = await call('kmr_asn_load', { p_inv: inv.id }); pick.login = ''; return draw('Login removed.'); }
      if (a === 'rowadd') { keepVeh(); keepLines(); pick.lines[t.dataset.sl].rows.push({ c: '', s: '', m: '', o: '', r: 'OK' }); return draw(); }
      if (a === 'rowdel') { keepVeh(); keepLines(); const o = pick.lines[t.dataset.sl]; if (o.rows.length > 1) o.rows.splice(+t.dataset.k, 1); else o.rows = [{ c: '', s: '', m: '', o: '', r: 'OK' }]; return draw(); }
    } catch (x) { say(x.message); }
  });
  document.addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.ir) { const o = pick.lines[t.dataset.ir]; if (o && o.rows[+t.dataset.k]) o.rows[+t.dataset.k][t.dataset.f] = t.value; } });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!box() || !box().contains(t)) return;
    if (t.dataset && t.dataset.ir) { const o = pick.lines[t.dataset.ir]; if (o && o.rows[+t.dataset.k]) o.rows[+t.dataset.k][t.dataset.f] = t.value; return; }
    const m = (t.name || '').match(/^asn_(c|r)_(\d+)$/); if (m) { keepVeh(); keepLines(); pick.lines[m[2]][m[1] === 'c' ? 'cert' : 'rm'] = t.value; return draw(); }
    if (t.name === 'asn_vk') { keepVeh(); keepLines(); pick.veh = t.value; return draw(); }
    if (t.name === 'asn_ik') { keepVeh(); keepLines(); pick.invKind = t.value; return draw(); }
    if (t.id === 'asn_login') { keepLines(); pick.login = t.value; P = null; return draw(); }
  });

  async function show(i) {
    if (!isSeg(i) || i.status !== 'issued') return; if (!inv || inv.id !== i.id) { P = null; pick.lines = {}; pick.veh = 'seg'; pick.invKind = 'app'; } inv = i;
    try { D = await call('kmr_asn_load', { p_inv: i.id }); } catch (e) { const b = box(); if (b) b.innerHTML = `<h3>ASN (Advance Shipping Notice) in the SEG portal</h3><p class="note">${esc(e.message)}</p>`; return; }
    draw(); if (!P && !busy && (D.logins || []).length && !(D.docs || []).some((d) => d.status !== 'failed') && !(i.extra || {}).asn_no && canEdit()) check();
  }
  const sync = async (force) => { try { return await post({ act: 'sync', force: !!force }); } catch (e) { return null; } };
  return { show, isSeg, sync };
})();
