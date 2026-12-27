/** Stock requests. Manager asks → admin approves with a wallet quote (goods + 3%) → manager funds wallet →
 *  admin scans the bags he hands over → wallet is debited and bags move to the manager. */
class OrdersPage extends Page {
  static STATUS = {
    requested: ['b-pending', 'Requested'], approved: ['b-executed', 'Approved — fund wallet'], issued: ['b-completed', 'Bags issued'],
    rejected: ['b-closed', 'Rejected'], cancelled: ['b-closed', 'Cancelled'], placed: ['b-pending', 'Legacy'], executed: ['b-completed', 'Legacy (done)']
  };
  _badge(o){ const s = OrdersPage.STATUS[o.status] || ['b-open', o.status]; return `<span class="badge ${s[0]}">${s[1]}</span>`; }
  _unit(o){ return o.bags ? `${o.bags} bags<div class="muted" style="font-size:11px">${Money.r2((o.bags * (o.kgPerBag||0))/100)} qtl</div>` : `${o.qty} qtl`; }

  render(){
    const isAdmin = this.user.role === 'admin';
    const list = this.filterList(isAdmin ? this.store.orders : this.store.orders.filter(o => o.managerId === this.user.uid));
    const rows = list.map(o => {
      const bal = this.app.wallet.balance(o.managerId), need = Number(o.requiredWallet||0), funded = bal + 0.001 >= need;
      let wal = '-';
      if(o.status === 'approved') wal = `Needs ${Fmt.inr(need)}<div class="muted" style="font-size:11px">Wallet ${Fmt.inr(bal)} ${funded ? '✔ funded' : '— short ' + Fmt.inr(need - bal)}</div>`;
      else if(o.status === 'issued') wal = `Paid ${Fmt.inr(Number(o.baseAmount||0) + Number(o.feeAmount||0))}<div class="muted" style="font-size:11px">goods ${Fmt.inr(o.baseAmount)} + fee ${Fmt.inr(o.feeAmount)}</div><div style="font-size:11px;font-weight:600;color:${OrderCalc.left(o) ? '#b26a00' : '#0a7a3d'}">Scanned ${o.receivedBags||0} / ${o.bags}${OrderCalc.left(o) ? '' : ' ✔'}</div>`;
      let act = '';
      if(isAdmin){
        if(o.status === 'requested' || o.status === 'placed') act = `<button class="btn btn-primary btn-small" onclick="App.pages.orders.openApprove('${o.id}')">Review</button>`;
        if(o.status === 'approved') act = `<button class="btn btn-primary btn-small" ${funded ? '' : 'disabled style="opacity:.5"'} onclick="App.pages.orders.openIssue('${o.id}')">Hand over bags</button>`;
        if(o.status === 'approved' && !funded) act += ` <button class="btn btn-secondary btn-small" onclick="App.pages.orders.remind('${o.id}')">Remind</button>`;
      } else {
        if(o.status === 'requested') act = `<button class="btn btn-danger btn-small" onclick="App.pages.orders.cancel('${o.id}')">Cancel</button>`;
        if(o.status === 'approved') act = `<button class="btn btn-primary btn-small" onclick="App.router.navigate('wallet')">${funded ? 'Wallet ready ✔' : 'Add money'}</button>`;
        if(o.status === 'issued') act = OrderCalc.left(o) ? `<button class="btn btn-primary btn-small" onclick="App.pages.stock.startReceive('${o.id}')">Scan bags (${OrderCalc.left(o)} left)</button>` : '<span class="badge b-completed">All scanned ✔</span>';
      }
      return `<tr><td>${Fmt.esc(o.product)}</td><td>${this._unit(o)}</td>
        <td>${o.rate ? Fmt.inr(o.rate) + '/qtl' : (o.adminRate ? Fmt.inr(o.adminRate) + '/qtl' : '-')}</td><td>${wal}</td>
        ${isAdmin ? `<td>${Fmt.esc(o.managerName)}</td>` : ''}<td>${this._badge(o)}</td><td style="white-space:nowrap">${act}</td></tr>`;
    }).join('');
    return `
    <div class="page-head"><p>${isAdmin ? 'A manager asks for a product → you approve with the wallet amount (goods + ' + PW_RULES.FEE_PCT + '%) → once his wallet shows it, hand over the bags. The manager scans each bag himself.' : 'Ask for a product. After approval, keep the shown amount in your wallet. When the admin hands over the bags, scan the QR of each bag here to put it in your stock.'}</p>
      ${!isAdmin ? `<button class="btn btn-primary btn-small" onclick="App.pages.orders.openModal()">${Icons.svg('plus',15)} New Request</button>` : ''}</div>
    ${this.searchInput('Search requests…')}
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Quantity</th><th>Cost rate</th><th>Wallet</th>${isAdmin ? '<th>Manager</th>' : ''}<th>Status</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="${isAdmin ? 7 : 6}">${this.emptyState('clipboard-list','No requests yet.')}</td></tr>`}</tbody></table></div>`;
  }

  /* ---------------- manager: new request ---------------- */
  openModal(){
    const ps = this.store.products.filter(p => Rates.bagKg(p) > 0 && Rates.cost(p) > 0);
    if(!ps.length){ alert('No product is ready yet (admin must set bag weight and cost rate).'); return; }
    Modal.open(`<h3>New Stock Request</h3>
      <div class="field"><label>Product</label><select id="oProduct" onchange="App.pages.orders.preview()">${ps.map(p => `<option value="${p.id}">${Fmt.esc(p.name)} — ${p.bagWeightKg} kg bag @ ${Fmt.inr(p.currentRate)}/qtl</option>`).join('')}</select></div>
      <div class="field"><label>Number of bags</label><input id="oBags" type="number" min="1" oninput="App.pages.orders.preview()"></div>
      <div class="card" id="oPrev" style="margin:8px 0 14px"></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.orders.save()">Send Request</button></div>`);
    this.preview();
  }
  preview(){
    const p = this._p(document.getElementById('oProduct').value), bags = Number(document.getElementById('oBags').value||0), q = Rates.quote(p, bags, Rates.cost(p));
    document.getElementById('oPrev').innerHTML = bags > 0
      ? `<div class="kv"><span>Quantity</span><b>${q.qtl} qtl (${q.kg} kg)</b></div><div class="kv"><span>Goods amount</span><b>${Fmt.inr(q.base)}</b></div><div class="kv"><span>Service fee ${PW_RULES.FEE_PCT}%</span><b>${Fmt.inr(q.fee)}</b></div><div class="kv"><span>Wallet needed</span><b>${Fmt.inr(q.total)}</b></div><p class="muted" style="margin:6px 0 0">Indicative — the admin confirms the final rate when approving.</p>`
      : '<span class="muted">Enter number of bags to see the amount.</span>';
  }
  _p(id){ return this.store.products.find(p => p.id === id); }
  async save(){
    const p = this._p(document.getElementById('oProduct').value), bags = Number(document.getElementById('oBags').value);
    if(!p || !bags || bags < 1 || bags > PW_RULES.MAX_BAGS_PER_BATCH) { alert('Enter a valid number of bags.'); return; }
    const q = Rates.quote(p, bags, Rates.cost(p));
    await this.db.collection('orders').add({
      product: p.name, productId: p.id, bags, kgPerBag: Rates.bagKg(p), qty: q.qtl, rate: Rates.cost(p), status: 'requested',
      managerId: this.user.uid, managerName: this.user.name, managerPhone: this.user.phone || '', createdAt: WalletService.stamp()
    });
    await this.app.activity.log('order', `${this.user.name} requested ${p.name} × ${bags} bags`);
    Modal.close();
  }
  async cancel(id){ if(confirm('Cancel this request?')) await this.db.collection('orders').doc(id).update({ status: 'cancelled' }); }

  /* ---------------- admin: review / approve ---------------- */
  showApprovalPrompt(o){
    if(o.status !== 'requested') return;
    Modal.open(`<h3>New stock request</h3>
      <p style="font-size:15px;line-height:1.6"><b>${Fmt.esc(o.managerName)}</b> wants <b>${o.bags} bags</b> of <b>${Fmt.esc(o.product)}</b>.</p>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Later</button><button class="btn btn-primary" onclick="App.pages.orders.openApprove('${o.id}')">Review</button></div>`);
  }
  openApprove(id){
    const o = this.store.orders.find(x => x.id === id); if(!o) return;
    if(!o.bags){ alert('This is an old-format order (quintal based). Please ask the manager to place a new request in bags.'); return; }
    const p = this._p(o.productId) || this.store.products.find(x => x.name === o.product);
    const rate = p ? Rates.cost(p) : Number(o.rate), q = Rates.quote({ bagWeightKg: o.kgPerBag }, o.bags, rate);
    Modal.open(`<h3>Approve request</h3>
      <p><b>${Fmt.esc(o.managerName)}</b> — ${Fmt.esc(o.product)} × ${o.bags} bags (${q.qtl} qtl)</p>
      <div class="field"><label>Cost rate for this order (₹ per quintal)</label><input id="apRate" type="number" value="${rate}" oninput="App.pages.orders.apPreview(${o.bags},${o.kgPerBag})"></div>
      <div class="card" id="apPrev"></div>
      <p class="muted">The manager is asked to keep the "Wallet needed" amount in his wallet. When it shows, you can issue the bags.</p>
      <div class="row"><button class="btn btn-danger btn-small" onclick="App.pages.orders.reject('${id}')">Reject</button><button class="btn btn-ghost" onclick="Modal.close()">Later</button><button class="btn btn-primary" onclick="App.pages.orders.approve('${id}')">Approve & message</button></div>`);
    this.apPreview(o.bags, o.kgPerBag);
  }
  apPreview(bags, kg){
    const q = Rates.quote({ bagWeightKg: kg }, bags, Number(document.getElementById('apRate').value||0));
    document.getElementById('apPrev').innerHTML = `<div class="kv"><span>Goods amount</span><b>${Fmt.inr(q.base)}</b></div><div class="kv"><span>Service fee ${PW_RULES.FEE_PCT}% (yours)</span><b>${Fmt.inr(q.fee)}</b></div><div class="kv"><span>Wallet needed</span><b>${Fmt.inr(q.total)}</b></div>`;
  }
  async approve(id){
    const o = this.store.orders.find(x => x.id === id), rate = Number(document.getElementById('apRate').value);
    if(!rate){ alert('Enter the rate.'); return; }
    const q = Rates.quote({ bagWeightKg: o.kgPerBag }, o.bags, rate);
    await this.db.collection('orders').doc(id).update({ status: 'approved', rate, baseAmount: q.base, feeAmount: q.fee, requiredWallet: q.total, approvedAt: WalletService.stamp(), approvedBy: this.user.name });
    await this.app.activity.log('order', `Approved ${o.product} × ${o.bags} bags for ${o.managerName} — wallet ${Fmt.inr(q.total)}`);
    Modal.close();
    WhatsAppService.open(o.managerPhone, `Namaste ${o.managerName} ji,\nAapki request approve ho gayi: ${o.product} × ${o.bags} bags (${q.qtl} quintal).\nKripya apne ERP wallet mein Rs. ${q.total.toLocaleString('en-IN')} rakhein (maal Rs. ${q.base.toLocaleString('en-IN')} + ${PW_RULES.FEE_PCT}% fee Rs. ${q.fee.toLocaleString('en-IN')}).\nWallet mein amount dikhte hi bags issue kar diye jaayenge.\n— Pacific Wisdom Agrotech`);
  }
  async reject(id){
    const o = this.store.orders.find(x => x.id === id);
    await this.db.collection('orders').doc(id).update({ status: 'rejected' });
    await this.app.activity.log('order', `Rejected request of ${o ? o.managerName : ''}`); Modal.close();
  }
  remind(id){
    const o = this.store.orders.find(x => x.id === id), bal = this.app.wallet.balance(o.managerId);
    WhatsAppService.open(o.managerPhone, `Namaste ${o.managerName} ji,\nAapki approved request (${o.product} × ${o.bags} bags) ke liye wallet mein Rs. ${Number(o.requiredWallet).toLocaleString('en-IN')} chahiye. Abhi wallet mein Rs. ${bal.toLocaleString('en-IN')} hai. Kripya Rs. ${Money.r2(o.requiredWallet - bal).toLocaleString('en-IN')} aur recharge karein.`);
  }

  /* ---------------- admin: hand over (no scanning by admin) ---------------- */
  openIssue(id){
    const o = this.store.orders.find(x => x.id === id), bal = this.app.wallet.balance(o.managerId);
    Modal.open(`<h3>Hand over bags — ${Fmt.esc(o.managerName)}</h3>
      <p><b>${Fmt.esc(o.product)}</b> × <b>${o.bags}</b> bags (${Money.r2(o.bags * o.kgPerBag / 100)} qtl)</p>
      <div class="card"><div class="kv"><span>Goods</span><b>${Fmt.inr(o.baseAmount)}</b></div><div class="kv"><span>Service fee ${PW_RULES.FEE_PCT}% (to you)</span><b>${Fmt.inr(o.feeAmount)}</b></div><div class="kv"><span>Debit from manager wallet</span><b>${Fmt.inr(Number(o.baseAmount) + Number(o.feeAmount))}</b></div><div class="kv"><span>Manager wallet now</span><b>${Fmt.inr(bal)}</b></div></div>
      <p class="muted">You do not scan anything. After this, the manager scans each bag's QR in his own app and the bags go into his stock. You can follow the "Scanned x / ${o.bags}" count here.</p>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" id="isGo" onclick="App.pages.orders.confirmIssue('${id}')">Confirm & debit wallet</button></div><div class="err" id="isErr"></div>`);
  }
  async confirmIssue(id){
    const o = this.store.orders.find(x => x.id === id), err = document.getElementById('isErr'), btn = document.getElementById('isGo');
    err.style.display = 'none'; btn.disabled = true; btn.textContent = 'Issuing…';
    try{
      await this.app.bags.issueOrder(o);
      await this.app.activity.log('order', `Issued ${o.bags} bags of ${o.product} to ${o.managerName}`);
      Modal.close();
      WhatsAppService.open(o.managerPhone, `Namaste ${o.managerName} ji,\n${o.product} ke ${o.bags} bags aapko issue ho gaye hain. Wallet se Rs. ${(Number(o.baseAmount)+Number(o.feeAmount)).toLocaleString('en-IN')} kat gaye.\nKripya ERP mein "My Stock" kholkar har bag ka QR scan karke apne stock mein jodein.\n— Pacific Wisdom Agrotech`);
    }catch(e){ err.textContent = e.message; err.style.display = 'block'; btn.disabled = false; btn.textContent = 'Confirm & debit wallet'; }
  }
}
