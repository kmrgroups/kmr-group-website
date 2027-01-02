/* Sales Invoicing: Bosch ASN (Advance Shipping Notice) file for SupplyOn. The app fills the file from the invoice in SupplyOn's own "Minimal FPA/ASN CSV" layout;
   the person uploads it in SupplyOn (Delivery > Advance Shipping Notices > Upload > Upload and Send > CSV Upload). SupplyOn's two-step sign-in stays with the person.
   Site and part details are set once on this screen and remembered for the unit. Uses the helpers of inv.html: $, esc, call, say, S, sett, xo, dmy, canEdit, load. */
window.BOSCH = (() => {
  const HEAD = 'Org Code Buyer;Plant Code;Order Number;Order Position;Buyer Part Number;Delivery Quantity;Shipment departure date;Shipment arrival date;Despatch Number;Invoice Number;Invoice Date;Shipper Name;Tracking ID;Package Type;Package Quantity;Customer Plant Name;Storage Location;Consignee Name;Dock;Seller Number;';
  // from SupplyOn's own files: Bidadi = one ASN per invoice (ASN no. = invoice no.), Jaipur = one ASN per day (ASN no. = date ddmmyyyy)
  const SITES = { 'BOSCH-BIDADI': { plant: '65B0', cpn: 'PS-65B0-BidP1', cons: 'BOSCH LIMITED - BidP', stor: '2000', dock: 'XXXXXXXXXX', days: 2, pkg: 'CN', mode: 'invoice' },
    'BOSCH LIMITED,(JAIPUR)': { plant: '5930', cpn: 'PS-5930-JaP', cons: 'Jaipur Plant PS', stor: '2000', dock: '41011', days: 2, pkg: 'CT', mode: 'day' } };
  const PARTS = { '1420328034': { dock: '11011', stor: '2000', pkg: 'CN', line: '001' } };
  const isBosch = (i) => /\bBOSCH\b/i.test(i.buyer_name || '');
  const pn = (c) => String(c || '').toUpperCase().replace(/[\s.\-_/]+/g, '');
  const packs = (p) => { const m = String(p || '').match(/\((\d+)\)/); return m ? +m[1] : ''; };
  const cfg = () => { const x = ((sett().extra || {}).bosch_asn) || {}; const sites = { ...SITES }; for (const [k, v] of Object.entries(x.sites || {})) sites[k] = { ...(SITES[k] || {}), ...v }; return { seller: x.seller || '0097006614', sites, parts: { ...PARTS, ...(x.parts || {}) } }; };
  const siteKey = (i) => String(i.buyer_code || i.buyer_name || '').toUpperCase().trim();
  const ymd = (d, add) => { const t = new Date(String(d).slice(0, 10) + 'T00:00:00'); t.setDate(t.getDate() + (+add || 0)); return t.getFullYear() + String(t.getMonth() + 1).padStart(2, '0') + String(t.getDate()).padStart(2, '0'); };
  const cell = (v) => String(v == null ? '' : v).replace(/[;\r\n]+/g, ' ').trim();
  let cur = null;   // the invoice on screen and what the person typed

  function rowsOf(i, c, edit) {
    const s = c.sites[siteKey(i)] || {};
    return (i.lines || []).filter((l) => Number(l.qty) > 0).map((l) => { const k = pn(l.item_code), p = c.parts[k] || {}, e = (edit && edit[l.sl]) || {};
      return { sl: l.sl, part: e.part ?? k, qty: e.qty ?? Number(l.qty), order: e.order ?? ((i.po_no || '') + '/' + (p.line || '001')), packs: e.packs ?? (packs(l.packing) || packs(xo(i).packages)), pkg: e.pkg ?? (p.pkg || s.pkg || 'CN'), dock: e.dock ?? (p.dock || s.dock || ''), stor: e.stor ?? (p.stor || s.stor || '') }; });
  }
  function lines(i, c, site, rows, desp) {
    return rows.map((r) => [cell('BOSCH'), cell(site.plant), cell(r.order), '-', cell(r.part), cell(r.qty), ymd(i.inv_date), ymd(i.inv_date, site.days), cell(desp || despOf(i, site)), '', '', '', '', cell(r.pkg), cell(r.packs), cell(site.cpn), cell(r.stor), cell(site.cons), cell(r.dock), cell(c.seller)].join(';') + ';');
  }
  const missing = (site, rows) => { const m = []; if (!site.plant) m.push('plant code'); if (!site.cpn) m.push('customer plant name'); if (!site.cons) m.push('consignee name');
    rows.forEach((r) => { if (!r.order || !/\//.test(r.order)) m.push(`order number of line ${r.sl} (PO/line, e.g. 56021517/001)`); if (!r.packs) m.push(`packets of line ${r.sl}`); if (!r.stor) m.push(`storage location of line ${r.sl}`); if (!r.dock) m.push(`dock of line ${r.sl}`); }); return m; };
  function download(name, text) { const b = new Blob(['\ufeff' + text + '\n'], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  async function remember(c, key, site, rows) {
    const x = ((sett().extra || {}).bosch_asn) || {}, sites = { ...(x.sites || {}), [key]: site }, parts = { ...(x.parts || {}) };
    rows.forEach((r) => { parts[pn(r.part)] = { dock: r.dock, stor: r.stor, pkg: r.pkg, line: (String(r.order).split('/')[1] || '001') }; });
    const v = { seller: c.seller, sites, parts }; await call('kmr_inv_bosch_asn_save', { p: v }); const s = sett(); s.extra = { ...(s.extra || {}), bosch_asn: v };
  }
  const despOf = (i, site) => site.mode === 'day' ? String(i.inv_date).slice(0, 10).split('-').reverse().join('') : i.inv_no;
  const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

  function box(i) {
    const c = cfg(), key = siteKey(i), site = { plant: '', cpn: '', cons: '', stor: '', dock: '', days: 2, ...(c.sites[key] || {}), ...((cur && cur.id === i.id && cur.site) || {}) }, rows = rowsOf(i, c, cur && cur.id === i.id ? cur.rows : null), x = xo(i);
    cur = { id: i.id, site, rows: Object.fromEntries(rows.map((r) => [r.sl, r])), desp: (cur && cur.id === i.id && cur.desp) || x.asn_no || despOf(i, site) };
    const ro = canEdit() ? '' : 'disabled', inp = (k, v, w, ph) => `<input data-bx="${k}" value="${esc(v ?? '')}" style="width:${w}px" placeholder="${esc(ph || '')}" ${ro}>`, sf = (k, lab, w, ph) => `<div><label style="display:block">${lab}</label>${inp('s.' + k, site[k], w, ph)}</div>`;
    return `<h3>ASN (Advance Shipping Notice) for Bosch — SupplyOn file</h3>
      ${x.bosch_asn_at ? `<p class="note"><b>File made on ${esc(new Date(x.bosch_asn_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))}</b> (ASN no. ${esc(x.asn_no || '')}). If it is not uploaded yet, upload it in SupplyOn.</p>` : ''}
      <div class="row">${sf('plant', 'Bosch plant code', 90, '65B0')}${sf('cpn', 'Customer plant name', 150, 'PS-65B0-BidP1')}${sf('cons', 'Consignee name', 180)}${sf('days', 'Transit days', 80)}<div><label style="display:block">ASN no. (despatch no.)</label>${inp('desp', cur.desp, 120)}</div><div><label style="display:block">Bosch supplier no.</label>${inp('seller', c.seller, 110)}</div></div>
      <div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Bosch part no.</th><th class="n">Qty</th><th>Order no. (PO/line)</th><th>Packets</th><th>Package type</th><th>Storage location</th><th>Dock</th></tr></thead><tbody>
      ${rows.map((r, k) => `<tr><td>${k + 1}</td><td>${inp(r.sl + '.part', r.part, 120)}</td><td class="n">${inp(r.sl + '.qty', r.qty, 80)}</td><td>${inp(r.sl + '.order', r.order, 130)}</td><td>${inp(r.sl + '.packs', r.packs, 60)}</td><td>${inp(r.sl + '.pkg', r.pkg, 60)}</td><td>${inp(r.sl + '.stor', r.stor, 80)}</td><td>${inp(r.sl + '.dock', r.dock, 110)}</td></tr>`).join('')}
      </tbody></table></div>
      ${site.mode === 'day' ? '<p class="note">For this Bosch plant one ASN covers the whole day (ASN no. = date). Use <b>Bosch ASN file for</b> on the invoice list to put all of the day\'s invoices in one file.</p>' : ''}
      <p class="note">Dispatch ${dmy(i.inv_date)}, arrival at Bosch ${dmy(ymd(i.inv_date, site.days).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'))}. The plant, dock and storage details are remembered for the next invoices.</p>
      ${canEdit() ? `<div class="row"><button class="btn" data-bz="one" style="background:#16a34a">Make SupplyOn ASN file</button><span class="mut">Then in SupplyOn: Delivery → Advance Shipping Notices → Upload → Upload and Send → CSV Upload, and choose this file.</span></div>` : ''}`;
  }
  function show(i) { const b = document.getElementById('bzbox'); if (b && isBosch(i)) b.innerHTML = box(i); }

  async function makeOne(i) {
    const c = cfg(), key = siteKey(i), site = cur.site, rows = Object.values(cur.rows), m = missing(site, rows);
    if (m.length) return say('Please fill: ' + m.join(', ') + '.');
    c.seller = (document.querySelector('[data-bx="seller"]') || {}).value || c.seller;
    download(`Bosch_ASN_${i.inv_no}_${stamp()}.csv`, HEAD + '\n' + lines(i, c, site, rows, cur.desp).join('\n'));
    try { await remember(c, key, site, rows); await call('kmr_inv_extra_save', { p_id: i.id, p_extra: { asn_no: cur.desp, asn_status: 'File made for SupplyOn', bosch_asn_at: new Date().toISOString() } }); await load(true); } catch (e) { say(e.message); return; }
    say('SupplyOn ASN file made. Upload it in SupplyOn: Upload → Upload and Send → CSV Upload.', 'ok'); const j = byId(i.id); if (j) show(j);
  }
  /** one file with all issued Bosch invoices of one day that have no file yet (for the invoice list) */
  function makeDay(list, day) {
    const c = cfg(), L = list.filter((i) => isBosch(i) && i.status === 'issued' && i.doc_type === 'INV' && String(i.inv_date).slice(0, 10) === day && !xo(i).bosch_asn_at);
    if (!L.length) return say('No Bosch invoice of ' + dmy(day) + ' is waiting for an ASN file.');
    const out = [], bad = [];
    for (const i of L) { const site = { days: 2, ...(c.sites[siteKey(i)] || {}) }, rows = rowsOf(i, c), m = missing(site, rows); if (m.length) { bad.push(i.inv_no); continue; } out.push(...lines(i, c, site, rows)); }
    if (!out.length) return say('Open these invoices once and fill the Bosch details: ' + bad.join(', '));
    download(`Bosch_ASN_${day}_${stamp()}.csv`, HEAD + '\n' + out.join('\n'));
    Promise.all(L.filter((i) => !bad.includes(i.inv_no)).map((i) => call('kmr_inv_extra_save', { p_id: i.id, p_extra: { asn_no: despOf(i, { days: 2, ...(c.sites[siteKey(i)] || {}) }), asn_status: 'File made for SupplyOn', bosch_asn_at: new Date().toISOString() } }))).then(() => load(true)).then(() => { if (!S.e && !S.view) drawInv(); }).catch(() => {});
    say(`SupplyOn ASN file made for ${L.length - bad.length} invoice(s).` + (bad.length ? ' Not in the file (details missing, open them once): ' + bad.join(', ') : ''), bad.length ? '' : 'ok');
  }

  document.addEventListener('input', (e) => { const t = e.target, k = t.dataset && t.dataset.bx; if (!k || !cur) return; const v = t.value.trim();
    if (k === 'desp') cur.desp = v; else if (k === 'seller') { /* read at make */ } else if (k.startsWith('s.')) cur.site[k.slice(2)] = k === 's.days' ? (+v || 0) : v; else { const [sl, f] = k.split('.'); if (cur.rows[sl]) cur.rows[sl][f] = f === 'qty' || f === 'packs' ? (+v || '') : v; } });
  document.addEventListener('click', (e) => { const t = e.target.closest('[data-bz]'); if (!t) return; if (t.dataset.bz === 'one') { const i = byId(S.view); if (i) makeOne(i); } });
  return { isBosch, show, makeDay };
})();
