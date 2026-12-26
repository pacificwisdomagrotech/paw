/** Manager: balance, recharge requests, statement.  Admin: confirm recharges, every manager's wallet, every transaction. */
class WalletPage extends Page {
  static TYPES = { recharge: 'Recharge', goods: 'Goods purchased', fee: 'Service fee', profit_share: 'Profit share', adjustment: 'Adjustment' };
  _typeLabel(t){ return WalletPage.TYPES[t] || t; }
  _ledgerRows(list, withMgr){
    const rows = list.slice(0, 200).map(e => `<tr><td>${Fmt.dateTime(e.createdAt)}</td>${withMgr ? `<td>${Fmt.esc(e.managerName)}</td>` : ''}<td>${this._typeLabel(e.type)}</td><td>${Fmt.esc(e.note)}</td>
      <td class="${e.amount < 0 ? 'neg' : 'pos'}">${e.amount < 0 ? '−' : '+'}${Fmt.inr(Math.abs(e.amount))}</td></tr>`).join('');
    return `<div class="table-wrap"><table><thead><tr><th>When</th>${withMgr ? '<th>Manager</th>' : ''}<th>Type</th><th>Details</th><th>Amount</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${withMgr ? 5 : 4}" class="muted">No transactions yet.</td></tr>`}</tbody></table></div>`;
  }

  render(){ return this.user.role === 'admin' ? this._admin() : this._manager(); }

  /* ---------------- manager ---------------- */
  _manager(){
    const bal = this.app.wallet.balance(this.user.uid), pending = this.store.recharges.filter(r => r.status === 'pending');
    const need = this.store.orders.filter(o => o.managerId === this.user.uid && o.status === 'approved');
    const rcRows = this.store.recharges.slice(0, 15).map(r => `<tr><td>${Fmt.date(r.createdAt)}</td><td>${Fmt.inr(r.amount)}</td><td>${Fmt.esc(r.utr||'-')}</td><td><span class="badge ${r.status==='confirmed'?'b-completed':(r.status==='rejected'?'b-closed':'b-pending')}">${r.status}</span></td></tr>`).join('');
    return `
    <div class="grid cards">
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('wallet',19)}</div></div><div class="stat-num ${bal < 0 ? 'neg' : ''}">${Fmt.inr(bal)}</div><div class="stat-label">Wallet balance</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('hourglass',19)}</div></div><div class="stat-num">${pending.length}</div><div class="stat-label">Recharges awaiting admin</div></div>
    </div>
    ${bal < 0 ? `<div class="notice-bar err">Your wallet is negative — the admin's ${PW_RULES.SHARE_PCT}% profit share was deducted after sales. Please recharge to clear the due.</div>` : ''}
    ${need.map(o => `<div class="notice-bar">Approved: <b>${Fmt.esc(o.product)} × ${o.bags} bags</b> — keep <b>${Fmt.inr(o.requiredWallet)}</b> in wallet ${bal + 0.001 >= o.requiredWallet ? '✔ you are ready, admin will issue the bags' : '(add ' + Fmt.inr(o.requiredWallet - bal) + ' more)'}</div>`).join('')}
    <div class="card" style="margin:16px 0"><div class="section-title">${Icons.svg('plus-circle',18)} Add money to wallet</div>
      <p class="muted">Pay the admin by UPI / bank transfer, then enter the amount and the payment reference (UTR) here. The admin confirms it and your wallet is credited. <i>(Online payment gateway will replace this step later.)</i></p>
      ${PW_RULES.ADMIN_UPI ? `<p>Pay to UPI: <b>${Fmt.esc(PW_RULES.ADMIN_UPI)}</b></p>` : ''}
      <div class="row"><div class="field"><label>Amount (₹)</label><input id="rcAmt" type="number" min="1"></div><div class="field"><label>UPI / bank reference (UTR)</label><input id="rcUtr"></div></div>
      <button class="btn btn-primary btn-small" onclick="App.pages.wallet.requestRecharge()">Send recharge request</button></div>
    ${rcRows ? `<div class="section-title" style="margin:16px 0 8px">My recharge requests</div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Amount</th><th>Reference</th><th>Status</th></tr></thead><tbody>${rcRows}</tbody></table></div>` : ''}
    <div class="section-title" style="margin:16px 0 8px">Wallet statement</div>
    ${this._ledgerRows(this.store.ledger, false)}`;
  }
  async requestRecharge(){
    const amount = Number(document.getElementById('rcAmt').value), utr = document.getElementById('rcUtr').value.trim();
    if(!amount || amount <= 0){ alert('Enter the amount.'); return; }
    if(!utr){ alert('Enter the payment reference (UTR) so the admin can match it.'); return; }
    await this.db.collection('recharges').add({ managerId: this.user.uid, managerName: this.user.name, amount: Money.r2(amount), utr, status: 'pending', createdAt: WalletService.stamp() });
    await this.app.activity.log('wallet', `${this.user.name} requested recharge ₹${amount}`);
    WhatsAppService.open(typeof SUPPORT_WHATSAPP !== 'undefined' ? SUPPORT_WHATSAPP : '', `Namaste,\nMaine ERP wallet recharge ke liye Rs. ${amount.toLocaleString('en-IN')} bheje hain.\nReference (UTR): ${utr}\nKripya confirm karein.\n— ${this.user.name}`);
  }

  /* ---------------- admin ---------------- */
  _admin(){
    const st = this.store, pend = st.recharges.filter(r => r.status === 'pending'), mgrs = st.managers();
    const filter = this._mgr || '';
    const mrows = mgrs.map(m => { const b = this.app.wallet.balance(m.id); return `<tr><td>${Fmt.esc(m.name)}</td><td>${Fmt.esc(m.mobile||'-')}</td><td class="${b < 0 ? 'neg' : ''}"><b>${Fmt.inr(b)}</b></td>
      <td><button class="btn btn-secondary btn-small" onclick="App.pages.wallet.openAdjust('${m.id}')">Adjust</button> <button class="btn btn-secondary btn-small" onclick="App.pages.wallet.filter('${m.id}')">Transactions</button></td></tr>`; }).join('');
    const prow = pend.map(r => `<tr><td>${Fmt.date(r.createdAt)}</td><td>${Fmt.esc(r.managerName)}</td><td><b>${Fmt.inr(r.amount)}</b></td><td>${Fmt.esc(r.utr||'-')}</td>
      <td><button class="btn btn-primary btn-small" onclick="App.pages.wallet.confirm('${r.id}')">Confirm</button> <button class="btn btn-danger btn-small" onclick="App.pages.wallet.rejectRc('${r.id}')">Reject</button></td></tr>`).join('');
    const earn = (t) => st.ledger.filter(e => e.type === t).reduce((a,e) => a + Number(e.adminCredit||0), 0);
    const led = filter ? st.ledger.filter(e => e.managerId === filter) : st.ledger;
    return `
    <div class="grid cards">
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('percent',19)}</div></div><div class="stat-num">${Fmt.inr(earn('fee'))}</div><div class="stat-label">${PW_RULES.FEE_PCT}% fee earned</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('hand-coins',19)}</div></div><div class="stat-num">${Fmt.inr(earn('profit_share'))}</div><div class="stat-label">${PW_RULES.SHARE_PCT}% profit share earned</div></div>
      <div class="stat-card"><div class="stat-top"><div class="stat-icon">${Icons.svg('wallet',19)}</div></div><div class="stat-num">${Fmt.inr(mgrs.reduce((a,m) => a + this.app.wallet.balance(m.id), 0))}</div><div class="stat-label">Total in manager wallets</div></div>
    </div>
    <div class="section-title" style="margin:16px 0 8px">Recharges to confirm (${pend.length})</div>
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Manager</th><th>Amount</th><th>UTR / reference</th><th></th></tr></thead><tbody>${prow || '<tr><td colspan="5" class="muted">Nothing pending.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">Manager wallets</div>
    <div class="table-wrap"><table><thead><tr><th>Manager</th><th>Mobile</th><th>Balance</th><th></th></tr></thead><tbody>${mrows || '<tr><td colspan="4" class="muted">No managers yet.</td></tr>'}</tbody></table></div>
    <div class="section-title" style="margin:16px 0 8px">${filter ? 'Transactions — ' + Fmt.esc((mgrs.find(m => m.id === filter)||{}).name) + ` <a class="muted" onclick="App.pages.wallet.filter('')" style="cursor:pointer">(show all)</a>` : 'All transactions'}</div>
    ${this._ledgerRows(led, true)}`;
  }
  filter(id){ this._mgr = id; this.app.router.render(); }
  async confirm(id){
    const r = this.store.recharges.find(x => x.id === id); if(!r || r.status !== 'pending') return;
    if(!confirm(`Confirm ${Fmt.inr(r.amount)} received from ${r.managerName} (ref ${r.utr||'-'})?`)) return;
    await this.app.wallet.confirmRecharge(r);
    await this.app.activity.log('wallet', `Confirmed recharge ${Fmt.inr(r.amount)} for ${r.managerName}`);
    const m = this.store.users.find(u => u.id === r.managerId);
    if(m && m.phone) WhatsAppService.open(m.phone, `Namaste ${m.name} ji,\nAapke wallet mein Rs. ${Number(r.amount).toLocaleString('en-IN')} jud gaye hain. Naya balance: Rs. ${(this.app.wallet.balance(m.id) + Number(r.amount)).toLocaleString('en-IN')}.\n— Pacific Wisdom Agrotech`);
  }
  async rejectRc(id){ if(confirm('Reject this recharge request?')) await this.db.collection('recharges').doc(id).update({ status: 'rejected' }); }
  openAdjust(id){
    const m = this.store.users.find(u => u.id === id);
    Modal.open(`<h3>Adjust wallet — ${Fmt.esc(m.name)}</h3><p class="muted">For corrections only. Use a negative number to deduct. Every adjustment is recorded in the ledger.</p>
      <div class="field"><label>Amount (₹, + or −)</label><input id="adAmt" type="number"></div><div class="field"><label>Reason</label><input id="adNote"></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.wallet.saveAdjust('${id}')">Save</button></div>`);
  }
  async saveAdjust(id){
    const amt = Number(document.getElementById('adAmt').value), note = document.getElementById('adNote').value.trim();
    if(!amt || !note){ alert('Enter amount and reason.'); return; }
    await this.app.wallet.adjust(this.store.users.find(u => u.id === id), amt, note);
    await this.app.activity.log('wallet', `${this.user.name} adjusted wallet by ${Fmt.inr(amt)}: ${note}`); Modal.close();
  }
}
