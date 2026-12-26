class UsersPage extends Page {
  render(){
    const rows = this.filterList(this.store.managers()).map(u => {
      const bal = this.app.wallet.balance(u.id), mb = this.store.bagsOf(u.id), sales = this.store.sales.filter(s => s.managerId === u.id);
      const profit = sales.reduce((a,s) => a + Number(s.profit||0), 0), share = sales.reduce((a,s) => a + Number(s.profitShare||0), 0);
      return `<tr>
        <td><b>${Fmt.esc(u.name)}</b><div class="muted" style="font-size:11px">DOB ${Fmt.esc(u.dob||'-')}</div></td>
        <td>${Fmt.esc(u.mobile || u.phone || '-')}<div class="muted" style="font-size:11px">${u.mustChangePassword ? 'temp password pending' : 'password set'}</div></td>
        <td>${u.aadhaar ? Aadhaar.mask(u.aadhaar) : '-'}</td>
        <td class="${bal < 0 ? 'neg' : ''}"><b>${Fmt.inr(bal)}</b></td>
        <td>${mb.filter(b => b.status === 'stock').length} <span class="muted">(+${mb.filter(b => b.status === 'issued').length} pending)</span></td>
        <td>${Fmt.inr(profit)}<div class="muted" style="font-size:11px">share ${Fmt.inr(share)}</div></td>
        <td style="white-space:nowrap">
          <button class="btn btn-secondary btn-small" onclick="App.pages.users.openDetail('${u.id}')">View</button>
          <button class="btn btn-secondary btn-small" onclick="App.pages.users.report('${u.id}','pdf')">${Icons.svg('file-text',13)} PDF</button>
          <button class="btn btn-secondary btn-small" onclick="App.pages.users.report('${u.id}','xlsx')">${Icons.svg('table',13)} Excel</button>
          <button class="btn btn-danger btn-small" onclick="App.pages.users.remove('${u.id}')">${Icons.svg('trash-2',13)}</button>
        </td></tr>`;
    }).join('');
    return `<div class="page-head"><p>Add managers. They sign in with their <b>mobile number</b> and a temporary password you share once; they set their own at first login. Only you can see their wallet, stock and profit.</p>
    <button class="btn btn-primary btn-small" onclick="App.pages.users.openModal()">${Icons.svg('user-plus',15)} Add Manager</button></div>
    ${this.searchInput('Search managers…')}
    <div class="table-wrap"><table><thead><tr><th>Manager</th><th>Login (mobile)</th><th>Aadhaar</th><th>Wallet</th><th>Bags in stock</th><th>Profit made</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="7">${this.emptyState('users','No managers added yet.')}</td></tr>`}</tbody></table></div>`;
  }

  openModal(){
    Modal.open(`<h3>Add Manager</h3>
      <div class="row"><div class="field"><label>First name *</label><input id="uFirst"></div><div class="field"><label>Middle name</label><input id="uMiddle" placeholder="optional"></div><div class="field"><label>Last name *</label><input id="uLast"></div></div>
      <div class="field"><label>Aadhaar number *</label><input id="uAadhaar" inputmode="numeric" maxlength="14" placeholder="12 digits"></div>
      <div class="row"><div class="field"><label>Mobile number * (this is the login ID)</label><input id="uMobile" inputmode="numeric" maxlength="10"></div><div class="field"><label>Date of birth *</label><input id="uDob" type="date"></div></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" id="uGo" onclick="App.pages.users.save()">Create Account</button></div>
      <div class="err" id="uErr"></div>`);
  }
  _pass(){
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', r = new Uint8Array(8); crypto.getRandomValues(r);
    return Array.from(r).map(x => a[x % a.length]).join('');
  }
  async save(){
    const g = id => document.getElementById(id).value.trim(), err = document.getElementById('uErr'), fail = m => { err.textContent = m; err.style.display = 'block'; };
    const first = g('uFirst'), middle = g('uMiddle'), last = g('uLast'), aadhaar = Aadhaar.clean(g('uAadhaar')), mobile = Phone.clean(g('uMobile')), dob = g('uDob');
    if(!first || !last) return fail('First and last name are required.');
    if(!Aadhaar.valid(aadhaar)) return fail('Aadhaar number looks wrong (12 digits, valid check digit).');
    if(!Phone.valid(mobile)) return fail('Enter a valid 10-digit mobile number.');
    if(!dob) return fail('Date of birth is required.');
    if(this.store.users.some(u => u.mobile === mobile)) return fail('A manager with this mobile number already exists.');
    const btn = document.getElementById('uGo'); btn.disabled = true; btn.textContent = 'Creating…'; err.style.display = 'none';
    const name = Fmt.name(first, middle, last), pass = this._pass(), email = mobile + '@' + PW_RULES.MANAGER_EMAIL_DOMAIN;
    try{
      const cred = await this.app.fb.secondaryAuth.createUserWithEmailAndPassword(email, pass);
      await this.db.collection('users').doc(cred.user.uid).set({
        name, firstName: first, middleName: middle, lastName: last, aadhaar, mobile, dob, email, phone: '91' + mobile, role: 'manager',
        twoFAEnabled: false, mustChangePassword: true, createdAt: WalletService.stamp()
      });
      await this.app.fb.secondaryAuth.signOut();
      await this.app.activity.log('user', `${this.user.name} added manager ${name}`);
      this.showCredentials(name, mobile, pass);
    }catch(e){
      try{ await this.app.fb.secondaryAuth.signOut(); }catch(_){}
      fail(e.code === 'auth/email-already-in-use' ? 'This mobile number already has a login. Remove it from Firebase Console → Authentication first.' : e.message);
      btn.disabled = false; btn.textContent = 'Create Account';
    }
  }
  showCredentials(name, mobile, pass){
    this._cred = { name, mobile, pass };
    Modal.open(`<h3>${Icons.svg('check-circle',18)} Manager created</h3>
      <p>Share these login details with <b>${Fmt.esc(name)}</b>. <b>The password is shown only now.</b></p>
      <div class="card"><div class="kv"><span>Login (mobile)</span><b>${mobile}</b></div><div class="kv"><span>Temporary password</span><b style="font-family:monospace;font-size:18px">${pass}</b></div></div>
      <p class="muted">He will be asked to set his own password at first login.</p>
      <button class="btn btn-primary" style="width:100%" onclick="App.pages.users.sendCred()">${Icons.svg('message-square',15)} Send on WhatsApp</button>
      <button class="btn btn-ghost" style="width:100%;margin-top:8px" onclick="Modal.close()">Done</button>`);
  }

  sendCred(){
    const c = this._cred;
    WhatsAppService.open('91' + c.mobile, `Namaste ${c.name} ji,\nPacific Wisdom Agrotech ERP mein aapka account ban gaya hai.\nLogin (mobile): ${c.mobile}\nTemporary password: ${c.pass}\nPehli baar login par apna naya password set kar lein.`);
  }

  openDetail(id){
    const u = this.store.users.find(x => x.id === id), bal = this.app.wallet.balance(id), mb = this.store.bagsOf(id), led = this.store.ledger.filter(e => e.managerId === id).slice(0, 8);
    Modal.open(`<h3>${Fmt.esc(u.name)}</h3>
      <div class="kv"><span>Mobile (login)</span><b>${Fmt.esc(u.mobile||'-')}</b></div><div class="kv"><span>Aadhaar</span><b>${Fmt.esc(Aadhaar.pretty(u.aadhaar||''))}</b></div><div class="kv"><span>Date of birth</span><b>${Fmt.esc(u.dob||'-')}</b></div>
      <div class="kv"><span>Wallet</span><b>${Fmt.inr(bal)}</b></div><div class="kv"><span>Bags: pending / stock / sold</span><b>${mb.filter(b => b.status==='issued').length} / ${mb.filter(b => b.status==='stock').length} / ${mb.filter(b => b.status==='sold').length}</b></div>
      <div class="section-title" style="margin-top:10px">Latest wallet entries</div>
      ${led.map(e => `<div class="kv"><span>${Fmt.date(e.createdAt)} · ${Fmt.esc(e.note)}</span><b class="${e.amount<0?'neg':'pos'}">${e.amount<0?'−':'+'}${Fmt.inr(Math.abs(e.amount))}</b></div>`).join('') || '<p class="muted">No entries.</p>'}
      <div class="row" style="margin-top:12px"><button class="btn btn-secondary" onclick="App.pages.users.report('${id}','pdf')">PDF report</button><button class="btn btn-secondary" onclick="App.pages.users.report('${id}','xlsx')">Excel report</button><button class="btn btn-primary" onclick="Modal.close()">Close</button></div>`);
  }
  report(id, kind){ this.app.reports.download(this.app.reports.forManager(id, '', ''), kind); }

  /** Removes his profile, which blocks login. Refuses while money or bags are still with him. */
  async remove(id){
    const u = this.store.users.find(x => x.id === id), bal = this.app.wallet.balance(id), live = this.store.bagsOf(id).filter(b => b.status !== 'sold').length;
    if(Math.abs(bal) > 0.005 || live){ alert(`Cannot remove ${u.name}: wallet is ${Fmt.inr(bal)} and ${live} bag(s) are still with him. Settle these first.`); return; }
    if(!confirm(`Remove ${u.name}'s access?\n\nHis history stays in reports. To erase his login credential too, delete him once in Firebase Console → Authentication.`)) return;
    await this.db.collection('users').doc(id).delete();
    await this.app.activity.log('user', `${this.user.name} removed manager ${u.name}`);
  }
}
