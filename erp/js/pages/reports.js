/** Consolidated reports. Manager → his own. Admin → his own consolidated, all managers, or any single manager. */
class ReportsPage extends Page {
  constructor(app){ super(app); this.st = { scope: '', preset: 'thisMonth', from: '', to: '' }; }
  render(){
    const isAdmin = this.user.role === 'admin', P = ReportService.presets(), st = this.st;
    if(st.preset !== 'custom' && P[st.preset]){ st.from = P[st.preset].from; st.to = P[st.preset].to; }
    const scopeSel = isAdmin ? `<div class="field"><label>Report for</label><select id="rpScope" onchange="App.pages.reports.set()">
        <option value="" ${!st.scope ? 'selected' : ''}>My consolidated report (admin)</option>
        ${this.store.managers().map(m => `<option value="${m.id}" ${st.scope === m.id ? 'selected' : ''}>Manager — ${Fmt.esc(m.name)}</option>`).join('')}</select></div>` : '';
    return `<div class="card" style="margin-bottom:14px"><div class="section-title">${Icons.svg('bar-chart-3',18)} Consolidated report</div>
      <div class="row">${scopeSel}
        <div class="field"><label>Period</label><select id="rpPreset" onchange="App.pages.reports.set()">${Object.keys(P).map(k => `<option value="${k}" ${st.preset === k ? 'selected' : ''}>${P[k].label}</option>`).join('')}<option value="custom" ${st.preset === 'custom' ? 'selected' : ''}>Custom dates…</option></select></div></div>
      <div class="row"><div class="field"><label>From</label><input id="rpFrom" type="date" value="${st.from}" onchange="App.pages.reports.setDates()"></div><div class="field"><label>To</label><input id="rpTo" type="date" value="${st.to}" onchange="App.pages.reports.setDates()"></div></div>
      <div class="row"><button class="btn btn-secondary btn-small" onclick="App.pages.reports.preview()">${Icons.svg('eye',14)} Preview</button>
        <button class="btn btn-primary btn-small" onclick="App.pages.reports.get('pdf')">${Icons.svg('file-text',14)} Download PDF</button>
        <button class="btn btn-primary btn-small" onclick="App.pages.reports.get('xlsx')">${Icons.svg('table',14)} Download Excel</button></div></div>
      <div id="rpOut"></div>`;
  }
  set(){
    const sc = document.getElementById('rpScope'); if(sc) this.st.scope = sc.value;
    this.st.preset = document.getElementById('rpPreset').value; this.app.router.render();
  }
  setDates(){ this.st.preset = 'custom'; this.st.from = document.getElementById('rpFrom').value; this.st.to = document.getElementById('rpTo').value; document.getElementById('rpPreset').value = 'custom'; }
  _build(){
    const sv = this.app.reports, st = this.st;
    if(this.user.role === 'admin') return st.scope ? sv.forManager(st.scope, st.from, st.to) : sv.forAdmin(st.from, st.to);
    return sv.forManager(this.user.uid, st.from, st.to);
  }
  preview(){ document.getElementById('rpOut').innerHTML = this.app.reports.html(this._build()); }
  get(kind){ this.app.reports.download(this._build(), kind); }
}
