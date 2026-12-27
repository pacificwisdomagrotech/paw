/** Manager: scan the bags the admin handed over straight into his own stock. */
class StockPage extends Page {
  render(){
    const mine = this.store.bags, uid = this.user.uid, open = OrderCalc.open(this.store.orders, uid);
    const stock = mine.filter(b => b.status === 'stock'), sold = mine.filter(b => b.status === 'sold'), waiting = OrderCalc.pending(this.store.orders, uid);
    const by = {}; stock.forEach(b => { const r = by[b.product] = by[b.product] || { n: 0, kg: 0, val: 0 }; r.n++; r.kg += Number(b.weightKg||0); r.val += Number(b.weightKg||0)/100 * Number(b.costRate||0); });
    const prod = Object.keys(by).map(p => { const pr = this.store.products.find(x => x.name === p); return `<tr><td>${Fmt.esc(p)}</td><td>${by[p].n}</td><td>${Money.r2(by[p].kg/100)} qtl</td><td>${Fmt.inr(by[p].val)}</td><td>${pr ? Fmt.inr(Rates.sell(pr)) + '/qtl' : '-'}</td></tr>`; }).join('');
    const list = this.filterList(stock).slice(0, 200).map(b => `<tr><td><b>${Fmt.esc(Fmt.short(b.code))}</b></td><td>${Fmt.esc(b.product)}</td><td>${b.weightKg} kg</td><td>${Fmt.date(b.receivedAt)}</td></tr>`).join('');
    const pend = open.map(o => `<tr><td>${Fmt.esc(o.product)}</td><td>${Fmt.date(o.issuedAt)}</td><td>${o.receivedBags||0} / ${o.bags}</td><td><button class="btn btn-primary btn-small" onclick="App.pages.stock.startReceive('${o.id}')">${Icons.svg('scan-line',14)} Scan ${OrderCalc.left(o)} bags</button></td></tr>`).join('');
    return `
    <div class="grid cards">
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('package',19)}</div></div><div class="stat-num">${stock.length}</div><div class="stat-label">Bags in my stock</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('scan-line',19)}</div></div><div class="stat-num">${waiting}</div><div class="stat-label">Bags still to scan</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('badge-check',19)}</div></div><div class="stat-num">${sold.length}</div><div class="stat-label">Bags sold</div></div>
    </div>
    ${open.length ? `<div class="section-title" style="margin:16px 0 8px">Bags handed over to me — scan each bag's QR</div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Issued on</th><th>Scanned</th><th></th></tr></thead><tbody>${pend}</tbody></table></div>`
      : '<div class="notice-bar" style="margin-top:14px">Nothing waiting. When the admin hands over bags for an approved request, they appear here to be scanned.</div>'}
    <div class="section-title" style="margin:16px 0 8px">Stock by product</div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Bags</th><th>Quantity</th><th>My cost</th><th>Today's selling rate</th></tr></thead><tbody>${prod || '<tr><td colspan="5" class="muted">No bags in stock yet.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">My bags in stock</div>${this.searchInput('Search by code or product…')}
    <div class="table-wrap"><table><thead><tr><th>Code</th><th>Product</th><th>Weight</th><th>Received</th></tr></thead><tbody>${list || '<tr><td colspan="4" class="muted">No bags.</td></tr>'}</tbody></table></div>`;
  }
  /** Opens the scanner for one issued order. Each good scan creates the bag in his stock. */
  startReceive(orderId){
    const o = this.store.orders.find(x => x.id === orderId);
    if(!o || !OrderCalc.left(o)){ alert('All bags of this order are already scanned.'); return; }
    QRScanner.open({ title: `${o.product} — ${OrderCalc.left(o)} bags to scan`, hint: 'Scan the QR on each bag you received', onCode: c => this.app.bags.receiveOne(orderId, c) });
  }
}

/** Admin: read-only bag traceability. He never scans to issue; managers do. */
class BagsPage extends Page {
  render(){
    const st = this.store, bags = st.bags, by = {};
    bags.forEach(b => { const r = by[b.product] = by[b.product] || { stock:0, sold:0 }; r[b.status]++; });
    const rows = Object.keys(by).map(p => `<tr><td>${Fmt.esc(p)}</td><td><b>${by[p].stock}</b></td><td>${by[p].sold}</td></tr>`).join('');
    const open = st.orders.filter(o => o.status === 'issued').map(o => `<tr><td>${Fmt.esc(o.managerName)}</td><td>${Fmt.esc(o.product)}</td><td>${Fmt.date(o.issuedAt)}</td><td>${o.bags}</td><td>${o.receivedBags||0}</td>
      <td>${OrderCalc.left(o) ? `<span class="badge b-pending">${OrderCalc.left(o)} not scanned</span>` : '<span class="badge b-completed">complete ✔</span>'}</td></tr>`).join('');
    const mg = st.managers().map(m => { const mb = bags.filter(b => b.managerId === m.id); return `<tr><td>${Fmt.esc(m.name)}</td><td>${OrderCalc.pending(st.orders, m.id)}</td><td>${mb.filter(b => b.status==='stock').length}</td><td>${mb.filter(b => b.status==='sold').length}</td></tr>`; }).join('');
    return `
    <div class="page-head"><p>You hand the bags over; each manager scans every bag's QR himself. A QR can be registered only once, so no bag can be counted twice. Compare "issued" with "scanned" below to spot any bag that was never scanned.</p></div>
    <div class="card" style="margin-bottom:14px"><div class="section-title">${Icons.svg('search',18)} Trace a bag</div>
      <div class="row"><div class="field"><input id="trCode" placeholder="Type or scan the bag code"></div><button class="btn btn-secondary btn-small" onclick="App.pages.bags.scanTrace()">Scan</button><button class="btn btn-primary btn-small" onclick="App.pages.bags.trace()">Trace</button></div></div>
    <div class="section-title" style="margin:8px 0">Issued vs scanned (per order)</div>
    <div class="table-wrap"><table><thead><tr><th>Manager</th><th>Product</th><th>Issued on</th><th>Bags issued</th><th>Scanned</th><th>Status</th></tr></thead><tbody>${open || '<tr><td colspan="6" class="muted">No issued orders yet.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">Bags by product</div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>In managers' stock</th><th>Sold</th></tr></thead><tbody>${rows || '<tr><td colspan="3" class="muted">No bags scanned yet.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">Bags by manager</div>
    <div class="table-wrap"><table><thead><tr><th>Manager</th><th>Not scanned yet</th><th>In stock</th><th>Sold</th></tr></thead><tbody>${mg || '<tr><td colspan="4" class="muted">No managers.</td></tr>'}</tbody></table></div>`;
  }
  scanTrace(){ QRScanner.open({ title: 'Trace a bag', onCode: async c => { document.getElementById('trCode').value = c; QRScanner.close(); await this.trace(); return 'Found'; } }); }
  async trace(){
    const code = document.getElementById('trCode').value.trim(); if(!code) return;
    const b = await this.app.bags.get(code); if(!b){ alert('This code has not been scanned by any manager yet.'); return; }
    const ev = [`<li><b>Scanned into ${Fmt.esc(b.managerName)}'s stock</b> — ${Fmt.dateTime(b.receivedAt)} (${Fmt.esc(b.product)}, ${b.weightKg} kg @ ${Fmt.inr(b.costRate)}/qtl)</li>`];
    if(b.soldAt){ const s = this.store.sales.find(x => x.id === b.saleId); ev.push(`<li><b>Sold</b> — ${Fmt.dateTime(b.soldAt)} · Invoice ${Fmt.esc(b.invoiceNo||'-')} · ${Fmt.esc(b.customerName||'')}${s && s.customer ? ' · ' + Fmt.esc(s.customer.mobile) : ''}</li>`); }
    Modal.open(`<h3>Bag ${Fmt.esc(Fmt.short(b.code))}</h3><p class="muted" style="word-break:break-all">${Fmt.esc(b.code)}</p><p>Status: <span class="badge b-open">${b.status}</span></p><ul class="timeline">${ev.join('')}</ul><button class="btn btn-primary" style="width:100%" onclick="Modal.close()">OK</button>`);
  }
}
