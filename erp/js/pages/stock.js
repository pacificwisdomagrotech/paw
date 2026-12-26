/** Manager: scan issued bags into his own warehouse, see what is in stock. */
class StockPage extends Page {
  render(){
    const mine = this.store.bags, issued = mine.filter(b => b.status === 'issued'), stock = mine.filter(b => b.status === 'stock'), sold = mine.filter(b => b.status === 'sold');
    const by = {}; stock.forEach(b => { const r = by[b.product] = by[b.product] || { n: 0, kg: 0, val: 0 }; r.n++; r.kg += Number(b.weightKg||0); r.val += Number(b.weightKg||0)/100 * Number(b.costRate||0); });
    const prod = Object.keys(by).map(p => { const pr = this.store.products.find(x => x.name === p); return `<tr><td>${Fmt.esc(p)}</td><td>${by[p].n}</td><td>${Money.r2(by[p].kg/100)} qtl</td><td>${Fmt.inr(by[p].val)}</td><td>${pr ? Fmt.inr(Rates.sell(pr)) + '/qtl' : '-'}</td></tr>`; }).join('');
    const pend = {}; issued.forEach(b => { pend[b.orderId] = pend[b.orderId] || { n: 0, product: b.product }; pend[b.orderId].n++; });
    const list = this.filterList(stock.concat(issued)).slice(0, 150).map(b => `<tr><td><b>${Fmt.esc(Fmt.short(b.code))}</b></td><td>${Fmt.esc(b.product)}</td><td>${b.weightKg} kg</td><td><span class="badge ${b.status==='stock'?'b-completed':'b-pending'}">${b.status==='stock'?'in my stock':'awaiting scan'}</span></td></tr>`).join('');
    return `
    <div class="grid cards">
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('package',19)}</div></div><div class="stat-num">${stock.length}</div><div class="stat-label">Bags in my stock</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('truck',19)}</div></div><div class="stat-num">${issued.length}</div><div class="stat-label">Issued, awaiting my scan</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('badge-check',19)}</div></div><div class="stat-num">${sold.length}</div><div class="stat-label">Bags sold</div></div>
    </div>
    <div class="page-head" style="margin-top:16px"><p>When the admin hands you bags, scan each bag's QR code here to add it to your warehouse.</p>
      <button class="btn btn-primary btn-small" onclick="App.pages.stock.scan()">${Icons.svg('scan-line',15)} Scan to receive bags</button></div>
    ${Object.keys(pend).length ? `<div class="notice-bar">Waiting to be scanned: ${Object.values(pend).map(p => `<b>${p.n}</b> × ${Fmt.esc(p.product)}`).join(', ')}</div>` : ''}
    <div class="section-title" style="margin:8px 0">Stock by product</div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Bags</th><th>Quantity</th><th>My cost</th><th>Today's selling rate</th></tr></thead><tbody>${prod || '<tr><td colspan="5" class="muted">No bags in stock yet.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">My bags</div>${this.searchInput('Search by code or product…')}
    <div class="table-wrap"><table><thead><tr><th>Code</th><th>Product</th><th>Weight</th><th>Status</th></tr></thead><tbody>${list || '<tr><td colspan="4" class="muted">No bags.</td></tr>'}</tbody></table></div>`;
  }
  scan(){ QRScanner.open({ title: 'Receive bags into my stock', onCode: c => this.app.bags.receive(c) }); }
}

/** Admin: register pre-printed bag QR codes, see where every bag is, trace one bag end-to-end. */
class BagsPage extends Page {
  render(){
    const bags = this.store.bags, by = {};
    bags.forEach(b => { const r = by[b.product] = by[b.product] || { warehouse:0, issued:0, stock:0, sold:0, kg:0 }; r[b.status]++; if(b.status === 'warehouse') r.kg += Number(b.weightKg||0); });
    const rows = Object.keys(by).map(p => `<tr><td>${Fmt.esc(p)}</td><td><b>${by[p].warehouse}</b><div class="muted" style="font-size:11px">${Money.r2(by[p].kg/100)} qtl</div></td><td>${by[p].issued}</td><td>${by[p].stock}</td><td>${by[p].sold}</td></tr>`).join('');
    const mg = this.store.managers().map(m => { const mb = bags.filter(b => b.managerId === m.id); return `<tr><td>${Fmt.esc(m.name)}</td><td>${mb.filter(b => b.status==='issued').length}</td><td>${mb.filter(b => b.status==='stock').length}</td><td>${mb.filter(b => b.status==='sold').length}</td></tr>`; }).join('');
    return `
    <div class="page-head"><p>Every bag already carries a QR. Register bags here when they reach your warehouse; after that each bag can be traced from warehouse → manager → customer.</p>
      <button class="btn btn-primary btn-small" onclick="App.pages.bags.openRegister()">${Icons.svg('scan-line',15)} Register bags</button></div>
    <div class="card" style="margin-bottom:14px"><div class="section-title">${Icons.svg('search',18)} Trace a bag</div>
      <div class="row"><div class="field"><input id="trCode" placeholder="Scan or type the bag code"></div><button class="btn btn-secondary btn-small" onclick="App.pages.bags.scanTrace()">Scan</button><button class="btn btn-primary btn-small" onclick="App.pages.bags.trace()">Trace</button></div></div>
    <div class="section-title" style="margin:8px 0">Bags by product</div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>In warehouse</th><th>Issued (not scanned)</th><th>With managers</th><th>Sold</th></tr></thead><tbody>${rows || '<tr><td colspan="5">' + this.emptyState('package','No bags registered yet — tap “Register bags”.') + '</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">Bags by manager</div>
    <div class="table-wrap"><table><thead><tr><th>Manager</th><th>Awaiting scan</th><th>In stock</th><th>Sold</th></tr></thead><tbody>${mg || '<tr><td colspan="4" class="muted">No managers.</td></tr>'}</tbody></table></div>`;
  }
  openRegister(){
    const ps = this.store.products.filter(p => Rates.bagKg(p) > 0);
    if(!ps.length){ alert('Add a product with its bag weight first (Products & Rates).'); return; }
    Modal.open(`<h3>Register bags into warehouse</h3>
      <div class="field"><label>Product in these bags</label><select id="rgProduct">${ps.map(p => `<option value="${p.id}">${Fmt.esc(p.name)} (${p.bagWeightKg} kg)</option>`).join('')}</select></div>
      <div class="field"><label>Lot / batch no. (optional)</label><input id="rgLot"></div>
      <button class="btn btn-primary" style="width:100%" onclick="App.pages.bags.scanRegister()">${Icons.svg('scan-line',15)} Start scanning</button>
      <div class="field" style="margin-top:12px"><label>Or paste many codes (one per line)</label><textarea id="rgPaste" rows="3"></textarea></div>
      <button class="btn btn-secondary btn-small" onclick="App.pages.bags.pasteRegister()">Register pasted codes</button>
      <div class="row" style="margin-top:12px"><button class="btn btn-ghost" onclick="Modal.close()">Close</button></div><div id="rgOut" class="muted"></div>`);
  }
  _prod(){ return this.store.products.find(p => p.id === document.getElementById('rgProduct').value); }
  scanRegister(){
    const p = this._prod(), lot = document.getElementById('rgLot').value.trim();
    QRScanner.open({ title: 'Register: ' + p.name, onCode: c => this.app.bags.registerOne(c, p, lot) });
  }
  async pasteRegister(){
    const p = this._prod(), lot = document.getElementById('rgLot').value.trim(), codes = document.getElementById('rgPaste').value.split('\n').map(x => x.trim()).filter(Boolean);
    let ok = 0, dup = 0; for(const c of codes){ try{ await this.app.bags.registerOne(c, p, lot); ok++; }catch(e){ dup++; } }
    document.getElementById('rgOut').textContent = `${ok} registered, ${dup} skipped (already registered).`; document.getElementById('rgPaste').value = '';
  }
  scanTrace(){ QRScanner.open({ title: 'Trace a bag', onCode: async c => { document.getElementById('trCode').value = c; QRScanner.close(); await this.trace(); return 'Found'; } }); }
  async trace(){
    const code = document.getElementById('trCode').value.trim(); if(!code) return;
    const b = await this.app.bags.get(code); if(!b){ alert('This code is not registered.'); return; }
    const ev = [`<li><b>Registered in warehouse</b> — ${Fmt.dateTime(b.createdAt)} (${Fmt.esc(b.product)}, ${b.weightKg} kg${b.lot ? ', lot ' + Fmt.esc(b.lot) : ''})</li>`];
    if(b.issuedAt) ev.push(`<li><b>Issued to ${Fmt.esc(b.managerName)}</b> — ${Fmt.dateTime(b.issuedAt)} @ ${Fmt.inr(b.costRate)}/qtl</li>`);
    if(b.receivedAt) ev.push(`<li><b>Received in manager's stock</b> — ${Fmt.dateTime(b.receivedAt)}</li>`);
    if(b.soldAt){ const s = this.store.sales.find(x => x.id === b.saleId); ev.push(`<li><b>Sold</b> — ${Fmt.dateTime(b.soldAt)} · Invoice ${Fmt.esc(b.invoiceNo||'-')} · ${Fmt.esc(b.customerName||'')}${s && s.customer ? ' · ' + Fmt.esc(s.customer.mobile) : ''}</li>`); }
    Modal.open(`<h3>Bag ${Fmt.esc(Fmt.short(b.code))}</h3><p class="muted" style="word-break:break-all">${Fmt.esc(b.code)}</p><p>Status: <span class="badge b-open">${b.status}</span></p><ul class="timeline">${ev.join('')}</ul><button class="btn btn-primary" style="width:100%" onclick="Modal.close()">OK</button>`);
  }
}
