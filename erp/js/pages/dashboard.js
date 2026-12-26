class DashboardPage extends Page {
  render(){ return this.user.role === 'admin' ? this._admin() : (this.user.role === 'manager' ? this._manager() : this._basic()); }

  _manager(){
    const uid = this.user.uid, st = this.store, bal = this.app.wallet.balance(uid), bags = st.bags;
    const mySales = st.sales.filter(s => s.managerId === uid), today = Fmt.today(), todaySales = mySales.filter(s => { const d = Fmt.ts(s.createdAt); return d && Fmt.key(d) === today; });
    const approved = st.orders.filter(o => o.managerId === uid && o.status === 'approved'), issued = bags.filter(b => b.status === 'issued').length;
    const recent = st.ledger.slice(0, 6);
    return `
    <div class="grid cards">
      ${this._stat('wallet', Fmt.inr(bal), 'Wallet balance', 'wallet')}
      ${this._stat('package', bags.filter(b => b.status === 'stock').length, 'Bags in my stock', 'stock')}
      ${this._stat('receipt', todaySales.length, 'Sales today', 'sales')}
      ${this._stat('trending-up', Fmt.inr(mySales.reduce((a,s) => a + Number(s.profit||0) - Number(s.profitShare||0), 0)), 'My profit (after admin share)', 'sales')}
    </div>
    ${approved.map(o => `<div class="notice-bar" style="margin-top:14px">Approved: <b>${Fmt.esc(o.product)} × ${o.bags} bags</b> — keep <b>${Fmt.inr(o.requiredWallet)}</b> in wallet ${bal + 0.001 >= o.requiredWallet ? '✔ ready' : '(add ' + Fmt.inr(o.requiredWallet - bal) + ')'}</div>`).join('')}
    ${issued ? `<div class="notice-bar" style="margin-top:14px"><b>${issued} bags</b> were issued to you — open <a onclick="App.router.navigate('stock')" style="cursor:pointer;text-decoration:underline">My Stock</a> and scan them in.</div>` : ''}
    <div class="section-title" style="margin:18px 0 8px">Recent wallet activity</div>
    <div class="table-wrap"><table><thead><tr><th>When</th><th>Details</th><th>Amount</th></tr></thead><tbody>
      ${recent.map(e => `<tr><td>${Fmt.date(e.createdAt)}</td><td>${Fmt.esc(e.note)}</td><td class="${e.amount<0?'neg':'pos'}">${e.amount<0?'−':'+'}${Fmt.inr(Math.abs(e.amount))}</td></tr>`).join('') || `<tr><td colspan="3">${this.emptyState('wallet','No wallet activity yet.')}</td></tr>`}</tbody></table></div>`;
  }

  _admin(){
    const st = this.store, mgrs = st.managers(), earn = t => st.ledger.filter(e => e.type === t).reduce((a,e) => a + Number(e.adminCredit||0), 0);
    const pendOrders = st.orders.filter(o => o.status === 'requested').length, toIssue = st.orders.filter(o => o.status === 'approved' && this.app.wallet.balance(o.managerId) + 0.001 >= o.requiredWallet).length;
    const pendRc = st.recharges.filter(r => r.status === 'pending').length;
    const recent = st.ledger.slice(0, 8);
    return `
    <div class="grid cards">
      ${this._stat('clipboard-list', pendOrders, 'Requests to approve', 'orders')}
      ${this._stat('truck', toIssue, 'Funded — ready to issue', 'orders')}
      ${this._stat('wallet', pendRc, 'Recharges to confirm', 'wallet')}
      ${this._stat('package', st.bags.filter(b => b.status === 'warehouse').length, 'Bags in warehouse', 'bags')}
      ${this._stat('percent', Fmt.inr(earn('fee')), PW_RULES.FEE_PCT + '% fee earned', 'wallet')}
      ${this._stat('hand-coins', Fmt.inr(earn('profit_share')), PW_RULES.SHARE_PCT + '% profit share earned', 'sales')}
      ${this._stat('users', mgrs.length, 'Managers', 'users')}
      ${this._stat('message-square', st.enquiries.filter(e => e.status !== 'closed').length, 'Open customer enquiries', 'enquiries')}
    </div>
    <div class="section-title" style="margin:18px 0 8px">Latest transactions (all managers)</div>
    <div class="table-wrap"><table><thead><tr><th>When</th><th>Manager</th><th>Details</th><th>Amount</th></tr></thead><tbody>
      ${recent.map(e => `<tr><td>${Fmt.date(e.createdAt)}</td><td>${Fmt.esc(e.managerName)}</td><td>${Fmt.esc(e.note)}</td><td class="${e.amount<0?'neg':'pos'}">${e.amount<0?'−':'+'}${Fmt.inr(Math.abs(e.amount))}</td></tr>`).join('') || `<tr><td colspan="4">${this.emptyState('wallet','No transactions yet.')}</td></tr>`}</tbody></table></div>`;
  }

  _basic(){
    const recent = this.store.enquiries.slice(0, 6);
    return `<div class="grid cards">${this._stat('message-square', this.store.enquiries.filter(e => e.status !== 'closed').length, 'Open Enquiries', 'enquiries')}</div>
    <div style="margin-top:20px" class="table-wrap"><table><thead><tr><th>Recent Enquiry</th><th>Product</th><th>Status</th></tr></thead><tbody>
      ${recent.map(e => `<tr><td>${Fmt.esc(e.customerName)}</td><td>${Fmt.esc(e.product)}</td><td><span class="badge ${e.status==='closed'?'b-closed':'b-open'}">${e.status||'open'}</span></td></tr>`).join('') || `<tr><td colspan="3">${this.emptyState('inbox','No enquiries logged yet.')}</td></tr>`}</tbody></table></div>`;
  }

  _stat(icon, num, label, targetPage){
    const clickable = targetPage ? `onclick="App.router.navigate('${targetPage}')" style="cursor:pointer"` : '';
    return `<div class="stat-card" ${clickable}><div class="stat-top"><div class="stat-icon">${Icons.svg(icon,19)}</div>${targetPage ? Icons.svg('chevron-right',16) : ''}</div><div class="stat-num">${num}</div><div class="stat-label">${label}</div></div>`;
  }
}
