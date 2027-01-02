/* Sales Invoicing: ASN (Advance Shipping Notice) for Advik (supplierportal.advik.co.in). The Advik portal has no data link, only its own screens,
   so this box shows every field of the portal's "Create ASN Against PO" screen, filled from the invoice, each with a Copy button, in the portal's order.
   (The robot that fills the portal by itself from the Unit-2 PC comes next.) Uses the helpers of inv.html: esc, say, call, dmy, n2, xo, canEdit, load, byId, S. */
window.ADVIK = (() => {
  const URL_ = 'https://supplierportal.advik.co.in/schedule/list';
  const isAdvik = (i) => /\bADVIK\b/i.test(i.buyer_name || '');
  const packs = (p) => { const m = String(p || '').match(/\((\d+)\)/); return m ? +m[1] : ''; };
  const kind = (p) => /tray/i.test(p || '') ? 'Tray' : /box/i.test(p || '') ? 'Box' : /bin/i.test(p || '') ? 'Bin' : String(p || '').replace(/^\(\d+\)\s*/, '').trim();
  const mem = { get: (k) => { try { return localStorage.getItem('kmr-advik-' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem('kmr-advik-' + k, v); } catch (e) { /* not kept */ } } };
  const copy = async (t) => { try { await navigator.clipboard.writeText(String(t)); say('Copied: ' + t, 'ok'); } catch (e) { say('Could not copy. Select the text and copy it.'); } };

  function box(i) {
    const x = xo(i), veh = String(i.vehicle_no || '').toUpperCase().replace(/\s+/g, ''), drv = mem.get('driver-' + veh), ls = (i.lines || []).filter((l) => Number(l.qty) > 0);
    let sl = 0; const f = (lab, v, id) => `<tr><td>${++sl}</td><td>${lab}</td><td>${id ? `<input id="${id}" value="${esc(v ?? '')}" style="width:220px">` : `<b>${esc(v ?? '')}</b>`}</td><td><button class="btn o sm" data-adv="copy" ${id ? `data-from="${id}"` : `data-v="${esc(v ?? '')}"`}>Copy</button></td></tr>`;
    const lines = ls.map((l, k) => { sl = 0; return `<div class="box" style="margin:8px 0"><b>${ls.length > 1 ? `Line ${k + 1}: ` : ''}${esc(l.item_code || '')}</b> — ${esc(l.description || '')}
      <p class="mut">In the Advik portal: Schedule Dispatches → List → the row with PO ${esc(i.po_no || '')} and item ${esc(l.item_code || '')} → ASN. Then fill in this order:</p>
      <div class="sc"><table class="lt"><thead><tr><th>Sl no</th><th>Advik portal field</th><th>Value from this invoice</th><th></th></tr></thead><tbody>
      ${f('E-Way Bill', i.ewb_no || '', 'adv_ewb')}${f('Tax Invoice Number', i.inv_no)}${f('Tax Invoice Date', dmy(i.inv_date))}${f('Invoice Quantity', Number(l.qty))}
      ${f('Driver Name', drv, 'adv_drv')}${f('Vehicle Number', veh)}${f('Packing Instruction', kind(l.packing || x.packages))}${f('Packing Instruction Quantity', packs(l.packing) || packs(x.packages))}${f('Invoice Value', Number(i.total).toFixed(2))}
      </tbody></table></div></div>`; }).join('');
    return `<h3>ASN (Advance Shipping Notice) for Advik</h3>
      ${x.asn_no ? `<p class="note"><b>ASN in the Advik portal: ${esc(x.asn_no)}</b>${x.asn_status ? ' · ' + esc(x.asn_status) : ''}</p>` : ''}
      ${!i.ewb_no ? '<p class="note" style="color:#B45309">This invoice has no e-way bill number in the app yet. Type it in the E-Way Bill box (Advik needs it).</p>' : ''}
      ${lines}
      <div class="row"><a class="btn o" href="${URL_}" target="_blank" rel="noopener">Open the Advik portal</a>${canEdit() ? `<input id="adv_asn" placeholder="ASN number from the portal" value="${esc(x.asn_no || '')}" style="width:260px"><button class="btn" data-adv="save">Save ASN number on this invoice</button>` : ''}</div>`;
  }
  function show(i) { const b = document.getElementById('advbox'); if (b && isAdvik(i)) b.innerHTML = box(i); }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-adv]'); if (!t) return;
    if (t.dataset.adv === 'copy') { const v = t.dataset.from ? (document.getElementById(t.dataset.from) || {}).value : t.dataset.v; return copy(v || ''); }
    if (t.dataset.adv === 'save') { const i = byId(S.view); if (!i) return; const a = ((document.getElementById('adv_asn') || {}).value || '').trim(); if (!/^\d{10,40}$/.test(a)) return say('Please paste the ASN number from the Advik portal (digits only).');
      const ewb = ((document.getElementById('adv_ewb') || {}).value || '').trim();
      try { await call('kmr_inv_extra_save', { p_id: i.id, p_extra: { asn_no: a, asn_status: 'Made in the Advik portal', asn_from: 'Advik portal', ...(ewb && !i.ewb_no ? { advik_ewb: ewb } : {}) } }); await load(true); say('ASN number saved on invoice ' + i.inv_no, 'ok'); const j = byId(i.id); if (j) show(j); } catch (x) { say(x.message); } }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'adv_drv') { const i = byId(S.view); if (i) mem.set('driver-' + String(i.vehicle_no || '').toUpperCase().replace(/\s+/g, ''), e.target.value.trim()); } });
  return { isAdvik, show };
})();
