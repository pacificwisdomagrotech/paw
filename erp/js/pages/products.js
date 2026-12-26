class ProductsPage extends Page {
  render(){
    const today = Fmt.today();
    const rows = this.filterList(this.store.products).map(p => {
      const w = Rates.bagKg(p), sell = Rates.sell(p, today), n = (p.rateSchedule||[]).length;
      const hist = (p.rateHistory||[]).slice(-2).reverse().map(r => `${r.date}: ₹${r.rate}`).join(' · ');
      return `<tr>
        <td>${Fmt.esc(p.name)}</td>
        <td>${w ? w + ' kg' : '<span class="badge b-closed">Set weight</span>'}</td>
        <td>${Fmt.inr(p.currentRate)} /qtl<div class="muted" style="font-size:11px">${hist || '-'}</div></td>
        <td>${Fmt.inr(sell)} /qtl<div class="muted" style="font-size:11px">${n ? n + ' date slabs' : 'single rate'}</div></td>
        <td style="white-space:nowrap">
          <button class="btn btn-secondary btn-small" onclick="App.pages.products.openRateModal('${p.id}')">Cost rate</button>
          <button class="btn btn-secondary btn-small" onclick="App.pages.products.openSchedule('${p.id}')">Selling rates</button>
          <button class="btn btn-secondary btn-small" onclick="App.pages.products.openEditModal('${p.id}')">${Icons.svg('pencil',13)}</button>
          <button class="btn btn-danger btn-small" onclick="App.pages.products.remove('${p.id}')">${Icons.svg('trash-2',13)}</button>
        </td></tr>`;
    }).join('');
    return `
    <div class="page-head"><p><b>Cost rate</b> is what a manager pays you per quintal (e.g. Beej Nigam price) — wallet needs cost + ${PW_RULES.FEE_PCT}%. <b>Selling rate</b> is the price managers must charge customers; it changes by date slab, exactly like your Excel.</p>
      <button class="btn btn-primary btn-small" onclick="App.pages.products.openAddModal()">${Icons.svg('plus',15)} Add Product</button></div>
    ${this.searchInput('Search products…')}
    <div class="table-wrap"><table><thead><tr><th>Product</th><th>Bag weight</th><th>Cost rate (→ Manager)</th><th>Today's selling rate</th><th></th></tr></thead>
    <tbody>${rows || `<tr><td colspan="5">${this.emptyState('wheat','No products yet — add your first one.')}</td></tr>`}</tbody></table></div>`;
  }
  _p(id){ return this.store.products.find(p => p.id === id); }

  openAddModal(){
    Modal.open(`<h3>Add Product</h3>
      <div class="field"><label>Product Name</label><input id="pName"></div>
      <div class="field"><label>Weight of one bag (kg)</label><input id="pKg" type="number" placeholder="e.g. 40"></div>
      <div class="field"><label>Cost rate — manager pays (₹ per quintal)</label><input id="pRate" type="number"></div>
      <div class="field"><label>Selling rate — to customer (₹ per quintal)</label><input id="pRetailRate" type="number"></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.products.save()">Save</button></div>`);
  }
  async save(){
    const name = document.getElementById('pName').value.trim(), kg = Number(document.getElementById('pKg').value);
    const rate = Number(document.getElementById('pRate').value), retailRate = Number(document.getElementById('pRetailRate').value);
    if(!name || !kg || !rate || !retailRate){ alert('Fill every field.'); return; }
    const today = Fmt.today();
    await this.db.collection('products').add({ name, bagWeightKg: kg, currentRate: rate, rateHistory: [{date:today, rate}], retailRate, retailRateHistory: [{date:today, rate:retailRate}], rateSchedule: [] });
    Modal.close();
  }
  openRateModal(id){
    const p = this._p(id);
    Modal.open(`<h3>Cost rate — ${Fmt.esc(p.name)}</h3>
      <p class="muted">What managers pay per quintal. Wallet needed = amount + ${PW_RULES.FEE_PCT}%. Current: ${Fmt.inr(p.currentRate)}/qtl.</p>
      <div class="field"><label>New cost rate (₹ per quintal)</label><input id="newRate" type="number"></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.products.saveRate('${id}')">Update</button></div>`);
  }
  async saveRate(id){
    const rate = Number(document.getElementById('newRate').value); if(!rate) return;
    const p = this._p(id), hist = (p.rateHistory||[]).concat([{ date: Fmt.today(), rate }]);
    await this.db.collection('products').doc(id).update({ currentRate: rate, rateHistory: hist });
    await this.app.activity.log('rate', `Cost rate of ${p.name} set to ₹${rate}/qtl`);
    Modal.close();
  }

  /* ---------- selling-rate schedule (the Excel "By 8 Aug To 15 Sep … +200" table) ---------- */
  openSchedule(id){
    const p = this._p(id); this._sid = id; this._draft = (p.rateSchedule||[]).map(r => ({...r}));
    this._paintSchedule();
  }
  _paintSchedule(){
    const p = this._p(this._sid), d = this._draft.sort((a,b) => a.from.localeCompare(b.from));
    Modal.open(`<h3>Selling rates — ${Fmt.esc(p.name)}</h3>
      <p class="muted">Managers always sell at the slab that contains today's date (${Fmt.today()}). Outside every slab, the fallback rate ${Fmt.inr(p.retailRate)} is used.</p>
      <div class="table-wrap"><table><thead><tr><th>From</th><th>To</th><th>₹ / qtl</th><th></th></tr></thead><tbody>
        ${d.map((r,i) => `<tr><td>${r.from}</td><td>${r.to}</td><td>${Fmt.inr(r.rate)}</td><td><button class="btn btn-danger btn-small" onclick="App.pages.products.delSlab(${i})">✕</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No slabs yet</td></tr>'}
      </tbody></table></div>
      <div class="section-title" style="margin-top:14px">Add one slab</div>
      <div class="row"><div class="field"><label>From</label><input id="sFrom" type="date"></div><div class="field"><label>To</label><input id="sTo" type="date"></div><div class="field"><label>₹ / qtl</label><input id="sRate" type="number"></div></div>
      <button class="btn btn-secondary btn-small" onclick="App.pages.products.addSlab()">Add slab</button>
      <div class="section-title" style="margin-top:14px">…or generate a ladder</div>
      <p class="muted" style="margin-top:0">Example: start 8 Aug at ₹5250, +₹200 every 10 days, 8 steps.</p>
      <div class="row"><div class="field"><label>Start date</label><input id="gStart" type="date"></div><div class="field"><label>First rate</label><input id="gRate" type="number"></div></div>
      <div class="row"><div class="field"><label>+ ₹ each step</label><input id="gInc" type="number" value="200"></div><div class="field"><label>Days per step</label><input id="gDays" type="number" value="10"></div><div class="field"><label>Steps</label><input id="gSteps" type="number" value="8"></div></div>
      <button class="btn btn-secondary btn-small" onclick="App.pages.products.genLadder()">Generate (replaces list above)</button>
      <div class="row" style="margin-top:16px"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.products.saveSchedule()">Save schedule</button></div>`);
  }
  delSlab(i){ this._draft.splice(i,1); this._paintSchedule(); }
  addSlab(){
    const from = document.getElementById('sFrom').value, to = document.getElementById('sTo').value, rate = Number(document.getElementById('sRate').value);
    if(!from || !to || !rate || to < from){ alert('Enter valid dates (To not before From) and a rate.'); return; }
    this._draft.push({ from, to, rate }); this._paintSchedule();
  }
  genLadder(){
    const start = document.getElementById('gStart').value, rate = Number(document.getElementById('gRate').value), inc = Number(document.getElementById('gInc').value||0), days = Number(document.getElementById('gDays').value), steps = Number(document.getElementById('gSteps').value);
    if(!start || !rate || days < 1 || steps < 1){ alert('Enter start date, first rate, days and steps.'); return; }
    this._draft = Array.from({length: steps}, (_, i) => ({ from: Fmt.addDays(start, i*days), to: Fmt.addDays(start, (i+1)*days - 1), rate: rate + i*inc }));
    this._paintSchedule();
  }
  async saveSchedule(){
    const d = this._draft.sort((a,b) => a.from.localeCompare(b.from));
    for(let i = 1; i < d.length; i++) if(d[i].from <= d[i-1].to){ alert(`Slabs overlap: ${d[i-1].from}→${d[i-1].to} and ${d[i].from}→${d[i].to}.`); return; }
    const p = this._p(this._sid);
    await this.db.collection('products').doc(this._sid).update({ rateSchedule: d });
    await this.app.activity.log('rate', `${this.user.name} updated selling-rate schedule of ${p.name} (${d.length} slabs)`);
    Modal.close();
  }

  openEditModal(id){
    const p = this._p(id);
    Modal.open(`<h3>Edit Product</h3><p class="muted">For fixing a typo or mistake. Use "Cost rate" / "Selling rates" for genuine rate changes.</p>
      <div class="field"><label>Product Name</label><input id="epName" value="${Fmt.esc(p.name)}"></div>
      <div class="field"><label>Weight of one bag (kg)</label><input id="epKg" type="number" value="${p.bagWeightKg||''}"></div>
      <div class="field"><label>Fallback selling rate (₹ per quintal)</label><input id="epRetail" type="number" value="${p.retailRate||''}"></div>
      <div class="row"><button class="btn btn-ghost" onclick="Modal.close()">Cancel</button><button class="btn btn-primary" onclick="App.pages.products.saveEdit('${id}')">Save Changes</button></div>`);
  }
  async saveEdit(id){
    const name = document.getElementById('epName').value.trim(), kg = Number(document.getElementById('epKg').value), retail = Number(document.getElementById('epRetail').value);
    if(!name || !kg || !retail) return;
    await this.db.collection('products').doc(id).update({ name, bagWeightKg: kg, retailRate: retail });
    await this.app.activity.log('product', `${this.user.name} edited product ${name}`);
    Modal.close();
  }
  async remove(id){
    const p = this._p(id);
    if(!confirm(`Delete "${p.name}"? Existing orders, bags and sales keep their own copy of the name.`)) return;
    await this.db.collection('products').doc(id).delete();
    await this.app.activity.log('product', `${this.user.name} deleted product ${p.name}`);
  }
}
