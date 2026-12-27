class SalesPage extends Page {
  render(){
    const isAdmin = this.user.role === 'admin';
    const list = this.filterList(isAdmin ? this.store.sales : this.store.sales.filter(s => s.managerId === this.user.uid));
    const rows = list.map(s => `<tr>
      <td>${Fmt.esc(s.invoiceNo || '-')}<div class="muted" style="font-size:11px">${Fmt.date(s.createdAt)}</div></td>
      ${isAdmin ? `<td>${Fmt.esc(s.managerName)}</td>` : ''}
      <td>${Fmt.esc(s.customerName || '-')}<div class="muted" style="font-size:11px">${s.customer ? Fmt.esc(s.customer.mobile) : ''}</div></td>
      <td>${Fmt.esc(s.product)}<div class="muted" style="font-size:11px">${s.bags ? s.bags + ' bags · ' : ''}${s.qty} qtl</div></td>
      <td>${Fmt.inr(s.sellRate)}/qtl</td><td><b>${s.amount ? Fmt.inr(s.amount) : '-'}</b></td>
      <td>${isAdmin ? Fmt.inr(s.profit) : Fmt.inr(Number(s.profit||0) - Number(s.profitShare||0))}</td>
      <td>${s.profitShare > 0 ? Fmt.inr(s.profitShare) : '-'}</td>
      <td style="white-space:nowrap">${s.invoiceNo ? `<button class="btn btn-secondary btn-small" onclick="App.pages.sales.invoice('${s.id}','print')">${Icons.svg('printer',13)}</button> <button class="btn btn-secondary btn-small" onclick="App.pages.sales.invoice('${s.id}','pdf')">${Icons.svg('download',13)}</button>` : ''}${isAdmin && s.customer ? ` <button class="btn btn-secondary btn-small" onclick="App.pages.sales.openDetail('${s.id}')">Details</button>` : ''}</td></tr>`).join('');
    const mine = isAdmin ? this.store.sales : this.store.sales.filter(s => s.managerId === this.user.uid);
    const tot = k => mine.reduce((a,s) => a + Number(s[k]||0), 0);
    return `
    <div class="grid cards">
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('receipt',19)}</div></div><div class="stat-num">${mine.length}</div><div class="stat-label">Invoices</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('banknote',19)}</div></div><div class="stat-num">${Fmt.inr(tot('amount'))}</div><div class="stat-label">Sales value</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('trending-up',19)}</div></div><div class="stat-num">${Fmt.inr(isAdmin ? tot('profitShare') : tot('profit') - tot('profitShare'))}</div><div class="stat-label">${isAdmin ? 'Your ' + PW_RULES.SHARE_PCT + '% share' : 'My profit after admin share'}</div></div>
    </div>
    <div class="page-head" style="margin-top:16px"><p>${isAdmin ? 'Every sale by every manager. The ' + PW_RULES.SHARE_PCT + '% share is added to your earnings automatically.' : 'Sell at today\'s fixed rate. The invoice is made for you; the admin\'s ' + PW_RULES.SHARE_PCT + '% profit share is settled from your wallet automatically.'}</p>
      ${!isAdmin ? `<button class="btn btn-primary btn-small" onclick="App.pages.sales.openModal()">${Icons.svg('plus',15)} New Sale</button>` : ''}</div>
    ${this.searchInput('Search sales…')}
    <div class="table-wrap"><table><thead><tr><th>Invoice</th>${isAdmin ? '<th>Manager</th>' : ''}<th>Customer</th><th>Product</th><th>Rate</th><th>Amount</th><th>${isAdmin ? 'Manager profit' : 'My profit'}</th><th>Admin share</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="${isAdmin ? 9 : 8}">${this.emptyState('banknote','No sales recorded yet.')}</td></tr>`}</tbody></table></div>`;
  }

  /* ---------------- new sale ---------------- */
  openModal(){
    const inStock = this.store.bags.filter(b => b.status === 'stock'), names = [...new Set(inStock.map(b => b.product))];
    if(!names.length){ alert('You have no bags in stock. Scan the bags you received first (My Stock → Scan).'); return; }
    this._s = { product: null, items: [] };
    Modal.open(`<h3>New Sale</h3>
      <div class="section-title">Customer</div>
      <div class="row"><div class="field"><label>First name *</label><input id="cFirst" autocomplete="off"></div><div class="field"><label>Middle name</label><input id="cMiddle"></div><div class="field"><label>Last name *</label><input id="cLast"></div></div>
      <div class="row"><div class="field"><label>Aadhaar number *</label><input id="cAadhaar" inputmode="numeric" maxlength="14" placeholder="12 digits"></div><div class="field"><label>Mobile number *</label><input id="cMobile" inputmode="numeric" maxlength="10" placeholder="10 digits"></div></div>
      <div class="section-title" style="margin-top:6px">Product & bags</div>
      <div class="field"><label>Product</label><select id="sProduct" onchange="App.pages.sales.pickProduct()">${names.map(n => `<option>${Fmt.esc(n)}</option>`).join('')}</select></div>
      <p class="muted" id="sRate" style="margin:-4px 0 8px"></p>
      <div class="row"><button class="btn btn-primary btn-small" onclick="App.pages.sales.scan()">${Icons.svg('scan-line',14)} Scan bags</button>
        <div class="field" style="max-width:90px"><input id="sN" type="number" min="1" placeholder="No."></div><button class="btn btn-secondary btn-small" onclick="App.pages.sales.autoAdd()">Auto-add</button></div>
      <div id="sList" class="codes" style="margin:8px 0"></div><div class="card" id="sTot" style="margin:8px 0"></div>
      <label class="check"><input type="checkbox" id="cConsent"> The customer agrees to his/her Aadhaar number being recorded for this purchase (only the last 4 digits are printed on the invoice).</label>
      <div class="row" style="margin-top:12px"><button class="btn btn-ghost" onclick="Modal.close();QRScanner.close()">Cancel</button><button class="btn btn-primary" id="sGo" onclick="App.pages.sales.save()">Save & Create Invoice</button></div>
      <div class="err" id="sErr"></div>`);
    this.pickProduct();
  }
  pickProduct(){
    const name = document.getElementById('sProduct').value, p = this.store.products.find(x => x.name === name);
    this._s = { product: p, items: [] };
    const rate = p ? Rates.sell(p) : 0; this._s.rate = rate;
    document.getElementById('sRate').innerHTML = `Today's fixed selling rate: <b>${Fmt.inr(rate)} / quintal</b> (${Fmt.today()})`;
    this._paint();
  }
  _paint(){
    const s = this._s; if(!document.getElementById('sList')) return;
    document.getElementById('sList').innerHTML = s.items.map((b,i) => `<span class="codechip">${Fmt.esc(Fmt.short(b.code))} · ${b.weightKg}kg <a onclick="App.pages.sales.drop(${i})">✕</a></span>`).join('') || '<span class="muted">No bags selected</span>';
    const c = SaleService.calc(s.items, s.rate);
    document.getElementById('sTot').innerHTML = s.items.length
      ? `<div class="kv"><span>${s.items.length} bags · ${c.qtl} qtl</span><b>Customer pays ${Fmt.inr(c.amount)}</b></div><div class="kv"><span>My purchase cost</span><b>${Fmt.inr(c.cost)}</b></div><div class="kv"><span>Profit</span><b>${Fmt.inr(c.profit)}</b></div><div class="kv"><span>Admin share ${PW_RULES.SHARE_PCT}% (from wallet)</span><b>${Fmt.inr(c.share)}</b></div><div class="kv"><span>My net profit</span><b>${Fmt.inr(c.net)}</b></div>`
      : '<span class="muted">Scan or add bags to see the amount.</span>';
  }
  drop(i){ this._s.items.splice(i,1); this._paint(); }
  async addCode(code){
    const s = this._s, id = await BagService.idFor(code), b = this.store.bags.find(x => x.id === id);
    if(!b) throw new Error('This bag is not in your stock.');
    if(b.status !== 'stock') throw new Error('Bag is ' + (b.status === 'sold' ? 'already sold' : 'not in stock yet — scan it in My Stock first') + '.');
    if(b.product !== s.product.name) throw new Error('This is ' + b.product + ', you selected ' + s.product.name + '.');
    if(s.items.some(x => x.id === id)) throw new Error('Already added.');
    if(s.items.length >= PW_RULES.MAX_BAGS_PER_BATCH) throw new Error('Too many bags in one invoice.');
    s.items.push(b); this._paint(); return `Added (${s.items.length} bags)`;
  }
  scan(){ QRScanner.open({ title: 'Scan bags being sold', onCode: c => this.addCode(c) }); }
  autoAdd(){
    const n = Number(document.getElementById('sN').value), s = this._s, have = new Set(s.items.map(x => x.id)); if(!n) return;
    const pool = this.store.bags.filter(b => b.status === 'stock' && b.product === s.product.name && !have.has(b.id));
    if(pool.length < n){ alert(`You only have ${pool.length} more bags of ${s.product.name} in stock.`); return; }
    pool.slice(0, n).forEach(b => s.items.push(b)); this._paint();
    alert('Give the customer exactly the bags listed here (check the last 8 characters of each QR).');
  }
  async save(){
    const g = id => document.getElementById(id).value.trim(), err = document.getElementById('sErr'), s = this._s;
    const first = g('cFirst'), middle = g('cMiddle'), last = g('cLast'), aadhaar = Aadhaar.clean(g('cAadhaar')), mobile = Phone.clean(g('cMobile'));
    const fail = m => { err.textContent = m; err.style.display = 'block'; };
    if(!first || !last) return fail('Enter the customer\'s first and last name.');
    if(!Aadhaar.valid(aadhaar)) return fail('Aadhaar number looks wrong — it must be 12 digits and pass the Aadhaar check.');
    if(!Phone.valid(mobile)) return fail('Enter a valid 10-digit mobile number.');
    if(!s.items.length) return fail('Add at least one bag.');
    if(!s.rate) return fail('No selling rate is set for this product today. Ask the admin to set it.');
    if(!document.getElementById('cConsent').checked) return fail('Please confirm the customer\'s consent.');
    const btn = document.getElementById('sGo'); btn.disabled = true; btn.textContent = 'Saving…'; err.style.display = 'none';
    try{
      const customer = { first, middle, last, full: Fmt.name(first, middle, last), aadhaar, mobile };
      const r = await this.app.sales.create({ customer, product: s.product, bags: s.items, sellRate: s.rate });
      await this.app.activity.log('sale', `${this.user.name} sold ${s.items.length} bags of ${s.product.name} — ${r.invoiceNo}`);
      const snap = await this.db.collection('sales').doc(r.id).get(); this._last = { id: r.id, ...snap.data() };
      Modal.close(); QRScanner.close(); this.showInvoice(this._last);
    }catch(e){ fail(e.message); btn.disabled = false; btn.textContent = 'Save & Create Invoice'; }
  }
  showInvoice(s){
    Modal.open(`<h3>${Icons.svg('check-circle',18)} Invoice ${Fmt.esc(s.invoiceNo)}</h3>
      <p style="font-size:15px;line-height:1.6">Collect <b>${Fmt.inr(s.amount)}</b> from <b>${Fmt.esc(s.customerName)}</b> for ${s.bags} bags (${s.qty} qtl) of ${Fmt.esc(s.product)}.</p>
      <div class="row"><button class="btn btn-primary" onclick="App.pages.sales.invoice('${s.id}','print')">${Icons.svg('printer',15)} Print</button><button class="btn btn-secondary" onclick="App.pages.sales.invoice('${s.id}','pdf')">${Icons.svg('download',15)} PDF</button>
        <button class="btn btn-secondary" onclick="App.pages.sales.whatsapp('${s.id}')">${Icons.svg('message-square',15)} WhatsApp</button></div>
      <button class="btn btn-ghost" style="width:100%;margin-top:10px" onclick="Modal.close()">Done</button>`);
  }
  _find(id){ return this.store.sales.find(s => s.id === id) || (this._last && this._last.id === id ? this._last : null); }
  async invoice(id, how){ const s = this._find(id); if(!s) return; if(how === 'print') await InvoiceService.print(s); else await InvoiceService.download(s); }
  whatsapp(id){
    const s = this._find(id); if(!s) return;
    WhatsAppService.open('91' + s.customer.mobile, `Namaste ${s.customerName} ji,\nPacific Wisdom Agrotech se khareedari ke liye dhanyavaad.\nInvoice ${s.invoiceNo}: ${s.product} × ${s.bags} bags (${s.qty} quintal) — Rs. ${Number(s.amount).toLocaleString('en-IN')}.\n— ${s.managerName}`);
  }
  openDetail(id){
    const s = this.store.sales.find(x => x.id === id), c = s.customer;
    Modal.open(`<h3>Sale ${Fmt.esc(s.invoiceNo||'')}</h3>
      <div class="kv"><span>Customer</span><b>${Fmt.esc(c.full)}</b></div><div class="kv"><span>Aadhaar</span><b>${Fmt.esc(Aadhaar.pretty(c.aadhaar))}</b></div><div class="kv"><span>Mobile</span><b>${Fmt.esc(c.mobile)}</b></div>
      <div class="kv"><span>Manager</span><b>${Fmt.esc(s.managerName)}</b></div><div class="kv"><span>Date</span><b>${Fmt.dateTime(s.createdAt)}</b></div>
      <div class="kv"><span>Amount / cost / profit / share</span><b>${Fmt.inr(s.amount)} / ${Fmt.inr(s.costAmount)} / ${Fmt.inr(s.profit)} / ${Fmt.inr(s.profitShare)}</b></div>
      <div class="section-title" style="margin-top:10px">Bag codes</div><div class="codes">${(s.bagCodes||[]).map(c => `<span class="codechip">${Fmt.esc(Fmt.short(c))}</span>`).join('')}</div>
      <button class="btn btn-primary" style="width:100%;margin-top:12px" onclick="Modal.close()">Close</button>`);
  }
}
