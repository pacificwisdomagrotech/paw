/* =============================================================================
   PW ERP v2 — wallet, QR bags, sales + invoice helpers.
   Change business numbers ONLY in PW_RULES below.
   ============================================================================= */
const PW_RULES = {
  FEE_PCT: 3,          // % of goods amount, charged to manager on top, credited to admin when the order is issued
  SHARE_PCT: 20,       // % of (selling price - purchase price) per bag, credited to admin on every sale
  MANAGER_EMAIL_DOMAIN: 'mgr.pwagrotech.com', // managers log in with mobile number; this builds their hidden login email
  ADMIN_UPI: '9975374625@upi',       // e.g. 'name@bank' — shown to managers on the recharge screen (optional)
  MAX_BAGS_PER_BATCH: 400,
  COMPANY: {
    name: 'Pacific Wisdom Agrotech Pvt. Ltd.',
    address: 'G-6, Abhiman Twins, 96 Dhanwantri Nagar, Rajendra Nagar, Indore (M.P.) 452012',
    contact: 'Ph: 9977096266, 8962799063 | pwagrtech@gmail.com',
    logoUrl: '../assets/logo.jpg'
  }
};

class Money { static r2(n){ return Math.round((Number(n||0) + Number.EPSILON) * 100) / 100; } }

class Fmt {
  static inr(n){ return '₹' + Number(n||0).toLocaleString('en-IN', {maximumFractionDigits: 2}); }
  static rs(n){ return 'Rs. ' + Number(n||0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}); }
  static key(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  static today(){ return Fmt.key(new Date()); }
  static ts(t){ return t && t.seconds ? new Date(t.seconds*1000) : null; }
  static date(t){ const d = Fmt.ts(t); return d ? d.toLocaleDateString('en-IN') : '-'; }
  static dateTime(t){ const d = Fmt.ts(t); return d ? d.toLocaleString('en-IN') : '-'; }
  static esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  static name(f,m,l){ return [f,m,l].map(x => (x||'').trim()).filter(Boolean).join(' '); }
  static short(code){ return String(code||'').slice(-8); }
  static addDays(key, n){ const [y,m,d] = key.split('-').map(Number); return Fmt.key(new Date(y, m-1, d+n)); }
  static fy(d=new Date()){ const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear()-1; return {start: y, label: String(y).slice(2) + '-' + String(y+1).slice(2)}; }
  static sortNew(a){ return a.sort((x,y) => ((y.createdAt&&y.createdAt.seconds)||0) - ((x.createdAt&&x.createdAt.seconds)||0)); }
}

class Rates {
  static cost(p){ return Number(p.currentRate||0); }
  static bagKg(p){ return Number(p.bagWeightKg||0); }
  /** Selling rate per quintal for a date, from the admin's date-wise schedule (falls back to the plain retail rate). */
  static sell(p, date){ date = date || Fmt.today(); const s = (p.rateSchedule||[]).find(r => r.from <= date && date <= r.to); return s ? Number(s.rate) : Number(p.retailRate||0); }
  /** Wallet maths from your Excel: goods = qtl x rate; fee = 3% of goods; wallet needed = goods + fee. */
  static quote(p, bags, rate){
    const kg = bags * Rates.bagKg(p), qtl = kg/100, base = Money.r2(qtl*rate), fee = Money.r2(base*PW_RULES.FEE_PCT/100);
    return { kg, qtl, base, fee, total: Money.r2(base+fee) };
  }
}

class Aadhaar {
  static _d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  static _p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  static clean(n){ return String(n||'').replace(/\D/g,''); }
  static valid(n){
    n = Aadhaar.clean(n);
    if(!/^[2-9]\d{11}$/.test(n)) return false;
    let c = 0; n.split('').reverse().forEach((ch,i) => { c = Aadhaar._d[c][Aadhaar._p[i%8][Number(ch)]]; });
    return c === 0;
  }
  static mask(n){ n = Aadhaar.clean(n); return n.length === 12 ? 'XXXX XXXX ' + n.slice(8) : '-'; }
  static pretty(n){ n = Aadhaar.clean(n); return n.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3'); }
}
class Phone { static valid(n){ return /^[6-9]\d{9}$/.test(String(n||'')); } static clean(n){ let d = String(n||'').replace(/\D/g,''); if(d.length===12 && d.startsWith('91')) d = d.slice(2); if(d.length===11 && d.startsWith('0')) d = d.slice(1); return d; } }

class Words {
  static _a = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  static _b = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  static _u(n){ return n < 20 ? Words._a[n] : Words._b[Math.floor(n/10)] + (n%10 ? ' ' + Words._a[n%10] : ''); }
  static inr(num){
    let n = Math.floor(num); const paise = Math.round((num - n) * 100);
    if(!n && !paise) return 'Zero Rupees Only';
    const parts = [], cr = Math.floor(n/1e7); n %= 1e7; const lk = Math.floor(n/1e5); n %= 1e5; const th = Math.floor(n/1e3); n %= 1e3; const h = Math.floor(n/100); n %= 100;
    if(cr) parts.push(Words._u(cr) + ' Crore'); if(lk) parts.push(Words._u(lk) + ' Lakh'); if(th) parts.push(Words._u(th) + ' Thousand');
    if(h) parts.push(Words._a[h] + ' Hundred'); if(n) parts.push(Words._u(n));
    return 'Rupees ' + (parts.join(' ') || 'Zero') + (paise ? ' and ' + Words._u(paise) + ' Paise' : '') + ' Only';
  }
}

/* ---------------------------- QR SCANNER ---------------------------- */
/** Camera QR scanner overlay. Uses the browser's BarcodeDetector when present (Android Chrome),
 *  otherwise jsQR. Always has a "type the code" box, so it still works if the camera is blocked. */
class QRScanner {
  static async open({ title, hint, onCode }){
    QRScanner.close();
    const el = document.createElement('div');
    el.id = 'scanBg'; el.className = 'scan-bg';
    el.innerHTML = `<div class="scan-box">
      <div class="scan-head"><b>${Fmt.esc(title)}</b><button class="btn btn-primary btn-small" id="scanX">Done</button></div>
      <div class="scan-video"><video id="scanVid" playsinline muted></video><div class="scan-frame"></div></div>
      <div class="scan-msg" id="scanMsg">${Fmt.esc(hint || 'Point the camera at the bag QR code')}</div>
      <div class="scan-manual"><input id="scanIn" placeholder="Or type / paste the code"><button class="btn btn-secondary btn-small" id="scanAdd">Add</button></div>
      <div class="scan-log" id="scanLog"></div></div>`;
    document.body.appendChild(el);
    QRScanner._on = true; QRScanner._last = {code:'', at:0};
    const msg = document.getElementById('scanMsg'), log = document.getElementById('scanLog');
    const handle = async (raw) => {
      const code = String(raw||'').trim(); if(!code) return;
      const now = Date.now(); if(code === QRScanner._last.code && now - QRScanner._last.at < 2500) return;
      QRScanner._last = {code, at: now};
      let ok = true, text = '';
      try{ text = await onCode(code) || 'Added'; }catch(e){ ok = false; text = e.message || String(e); }
      msg.textContent = text; msg.className = 'scan-msg ' + (ok ? 'ok' : 'err');
      if(navigator.vibrate) navigator.vibrate(ok ? 60 : [80,60,80]);
      log.insertAdjacentHTML('afterbegin', `<div class="${ok?'ok':'err'}">${ok?'✔':'✖'} <b>${Fmt.esc(Fmt.short(code))}</b> — ${Fmt.esc(text)}</div>`);
    };
    document.getElementById('scanX').onclick = QRScanner.close;
    const addManual = () => { const i = document.getElementById('scanIn'); const v = i.value; i.value = ''; handle(v); };
    document.getElementById('scanAdd').onclick = addManual;
    document.getElementById('scanIn').onkeydown = e => { if(e.key === 'Enter'){ e.preventDefault(); addManual(); } };
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      QRScanner._stream = stream;
      const vid = document.getElementById('scanVid'); vid.srcObject = stream; await vid.play();
      const detector = ('BarcodeDetector' in window) ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const tick = async () => {
        if(!QRScanner._on) return;
        try{
          if(vid.readyState >= 2){
            let code = null;
            if(detector){ const r = await detector.detect(vid); if(r.length) code = r[0].rawValue; }
            else if(window.jsQR){
              const w = Math.min(640, vid.videoWidth), h = Math.round(vid.videoHeight * w / vid.videoWidth);
              cv.width = w; cv.height = h; cx.drawImage(vid, 0, 0, w, h);
              const r = jsQR(cx.getImageData(0, 0, w, h).data, w, h); if(r) code = r.data;
            }
            if(code) await handle(code);
          }
        }catch(e){}
        QRScanner._t = setTimeout(tick, 250);
      };
      tick();
    }catch(e){
      msg.textContent = 'Camera not available (' + (e.name || 'error') + '). You can type the code below.'; msg.className = 'scan-msg err';
    }
  }
  static close(){
    QRScanner._on = false; clearTimeout(QRScanner._t);
    if(QRScanner._stream){ QRScanner._stream.getTracks().forEach(t => t.stop()); QRScanner._stream = null; }
    const el = document.getElementById('scanBg'); if(el) el.remove();
  }
}

/* ---------------------------- WALLET ---------------------------- */
/** Wallet balance is never stored as a single editable number. It is the SUM of ledger entries,
 *  so every rupee is traceable. amount > 0 = credit to manager, amount < 0 = debit.
 *  adminCredit = what the admin earned from that entry. */
class WalletService {
  constructor(app){ this.app = app; }
  get db(){ return this.app.fb.db; }
  static stamp(){ return firebase.firestore.FieldValue.serverTimestamp(); }
  balance(managerId){ return Money.r2(this.app.store.ledger.filter(e => e.managerId === managerId).reduce((a,e) => a + Number(e.amount||0), 0)); }
  async freshBalance(managerId){
    const s = await this.db.collection('ledger').where('managerId','==',managerId).get();
    return Money.r2(s.docs.reduce((a,d) => a + Number(d.data().amount||0), 0));
  }
  entry(m, type, amount, adminCredit, note, ref){
    const u = this.app.currentUser;
    return { managerId: m.id || m.managerId, managerName: m.name || m.managerName, type, amount: Money.r2(amount), adminCredit: Money.r2(adminCredit||0),
      note: note||'', refType: ref ? ref.type : '', refId: ref ? ref.id : '', by: u.uid, byName: u.name, createdAt: WalletService.stamp() };
  }
  async confirmRecharge(rc){
    const b = this.db.batch();
    b.update(this.db.collection('recharges').doc(rc.id), { status:'confirmed', confirmedAt: WalletService.stamp(), confirmedBy: this.app.currentUser.name });
    b.set(this.db.collection('ledger').doc(), this.entry({id:rc.managerId,name:rc.managerName}, 'recharge', rc.amount, 0, 'Wallet recharge' + (rc.utr ? ' (Ref ' + rc.utr + ')' : ''), {type:'recharge', id:rc.id}));
    await b.commit();
  }
  async adjust(m, amount, note){ await this.db.collection('ledger').add(this.entry(m, 'adjustment', amount, 0, note || 'Manual adjustment')); }
}

/* ---------------------------- BAGS (QR traceability) ---------------------------- */
/** Pending-scan maths: an issued order is "open" until the manager has scanned all of its bags. */
class OrderCalc {
  static left(o){ return o.status === 'issued' ? Math.max(0, Number(o.bags||0) - Number(o.receivedBags||0)) : 0; }
  static pending(orders, managerId){ return orders.filter(o => !managerId || o.managerId === managerId).reduce((a,o) => a + OrderCalc.left(o), 0); }
  static open(orders, managerId){ return orders.filter(o => o.managerId === managerId && OrderCalc.left(o) > 0); }
}

class BagService {
  constructor(app){ this.app = app; }
  get db(){ return this.app.fb.db; }
  static async idFor(code){
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code).trim()));
    return Array.from(new Uint8Array(h)).map(x => x.toString(16).padStart(2,'0')).join('').slice(0,32);
  }
  async get(code){ const id = await BagService.idFor(code); const s = await this.db.collection('bags').doc(id).get(); return s.exists ? { id, ...s.data() } : null; }

  /** Admin: hand over the bags. The admin scans nothing. Wallet money (goods + 3% fee) moves in ONE transaction. */
  async issueOrder(order){
    const app = this.app, db = this.db;
    if(order.status !== 'approved') throw new Error('Order is no longer in Approved state.');
    const bal = await app.wallet.freshBalance(order.managerId);
    if(bal + 0.001 < order.requiredWallet) throw new Error(`Manager wallet is ${Fmt.inr(bal)} — needs ${Fmt.inr(order.requiredWallet)}.`);
    const oref = db.collection('orders').doc(order.id), m = { id: order.managerId, name: order.managerName };
    await db.runTransaction(async tx => {
      const os = await tx.get(oref);
      if(!os.exists || os.data().status !== 'approved') throw new Error('Order is no longer in Approved state.');
      tx.set(db.collection('ledger').doc(), app.wallet.entry(m, 'goods', -order.baseAmount, order.baseAmount, `${order.product} × ${order.bags} bags (${Money.r2(order.bags*order.kgPerBag/100)} qtl @ ${Fmt.inr(order.rate)})`, {type:'order', id:order.id}));
      tx.set(db.collection('ledger').doc(), app.wallet.entry(m, 'fee', -order.feeAmount, order.feeAmount, `${PW_RULES.FEE_PCT}% service fee on ${Fmt.inr(order.baseAmount)}`, {type:'order', id:order.id}));
      tx.update(oref, { status:'issued', issuedAt: WalletService.stamp(), receivedBags: 0 });
    });
  }

  /** Manager: scan ONE bag of an issued order straight into his own stock. The bag's product, weight and cost
   *  come from the order, never from the manager. A QR can be registered only once, ever. */
  async receiveOne(orderId, code){
    const u = this.app.currentUser, db = this.db; code = String(code||'').trim();
    if(!code) throw new Error('Empty code.');
    const id = await BagService.idFor(code), bref = db.collection('bags').doc(id), oref = db.collection('orders').doc(orderId);
    let msg = '';
    try{
      await db.runTransaction(async tx => {
        const os = await tx.get(oref); if(!os.exists) throw new Error('Order not found.');
        const o = os.data(), got = Number(o.receivedBags||0);
        if(o.managerId !== u.uid || o.status !== 'issued') throw new Error('This order is not open for scanning.');
        if(got >= o.bags) throw new Error(`All ${o.bags} bags of this order are already scanned.`);
        const bs = await tx.get(bref);
        if(bs.exists){ const b = bs.data(); throw new Error(b.managerId !== u.uid ? 'This QR is already registered with another manager.' : (b.status === 'sold' ? 'This bag was already sold.' : 'Already scanned into your stock.')); }
        tx.set(bref, { code, product: o.product, productId: o.productId||'', weightKg: Number(o.kgPerBag), costRate: Number(o.rate), status:'stock',
          managerId: u.uid, managerName: u.name, orderId, receivedAt: WalletService.stamp(), createdAt: WalletService.stamp() });
        tx.update(oref, { receivedBags: got + 1 });
        msg = `${o.product} · ${o.kgPerBag} kg — ${got + 1} of ${o.bags} scanned`;
      });
    }catch(e){
      if(e.code === 'permission-denied') throw new Error('This QR is already registered with another order/manager.');
      throw e;
    }
    return msg;
  }
}

/* ---------------------------- SALES + INVOICE ---------------------------- */
class SaleService {
  constructor(app){ this.app = app; }
  get db(){ return this.app.fb.db; }
  /** Pure maths for one sale, bag by bag (so profit/share follow each bag's own purchase price). */
  static calc(bags, sellRate){
    let kg = 0, amount = 0, cost = 0, share = 0, profit = 0;
    bags.forEach(b => {
      const w = Number(b.weightKg), sell = w/100*sellRate, buy = w/100*Number(b.costRate), pr = sell - buy;
      kg += w; amount += sell; cost += buy; profit += pr; share += Math.max(0, pr) * PW_RULES.SHARE_PCT/100;
    });
    return { kg, qtl: kg/100, amount: Money.r2(amount), cost: Money.r2(cost), profit: Money.r2(profit), share: Money.r2(share), net: Money.r2(profit - share) };
  }
  async create({ customer, product, bags, sellRate }){
    const app = this.app, db = this.db, u = app.currentUser, fy = Fmt.fy();
    if(bags.length > PW_RULES.MAX_BAGS_PER_BATCH) throw new Error('Too many bags in one invoice.');
    const calc = SaleService.calc(bags, sellRate);
    const bagRefs = bags.map(b => db.collection('bags').doc(b.id)), cref = db.collection('invoiceCounters').doc('fy' + fy.label), sref = db.collection('sales').doc();
    let invoiceNo = '';
    await db.runTransaction(async tx => {
      const cs = await tx.get(cref); const snaps = await Promise.all(bagRefs.map(r => tx.get(r)));
      snaps.forEach(s => { const b = s.data(); if(!s.exists || b.status !== 'stock' || b.managerId !== u.uid) throw new Error('A selected bag is no longer in your stock.'); });
      const n = cs.exists ? cs.data().n + 1 : 1; invoiceNo = `PW/${fy.label}/${String(n).padStart(5,'0')}`;
      tx.set(cref, { n });
      bagRefs.forEach(r => tx.update(r, { status:'sold', soldAt: WalletService.stamp(), saleId: sref.id, invoiceNo, customerName: customer.full }));
      tx.set(sref, {
        invoiceNo, product: product.name, productId: product.id, bags: bags.length, qty: calc.qtl, kg: calc.kg, sellRate, adminRate: Money.r2(calc.cost / (calc.qtl||1)),
        amount: calc.amount, costAmount: calc.cost, profit: calc.profit, profitShare: calc.share, shareRate: PW_RULES.SHARE_PCT,
        customer, customerName: customer.full, bagCodes: bags.map(b => b.code), bagIds: bags.map(b => b.id),
        managerId: u.uid, managerName: u.name, paymentStatus: 'completed', createdAt: WalletService.stamp()
      });
      if(calc.share > 0) tx.set(db.collection('ledger').doc(), app.wallet.entry({id:u.uid,name:u.name}, 'profit_share', -calc.share, calc.share, `${PW_RULES.SHARE_PCT}% profit share on ${invoiceNo}`, {type:'sale', id:sref.id}));
    });
    return { id: sref.id, invoiceNo, calc };
  }
}

class InvoiceService {
  static async logo(){
    try{
      const r = await fetch(PW_RULES.COMPANY.logoUrl); if(!r.ok) return null;
      const blob = await r.blob();
      return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
    }catch(e){ return null; }
  }
  static async build(s){
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit:'mm', format:'a4' }), C = PW_RULES.COMPANY, logo = await InvoiceService.logo();
    const date = s.createdAt && s.createdAt.seconds ? new Date(s.createdAt.seconds*1000) : new Date();
    if(logo){ try{ doc.addImage(logo, 'JPEG', 14, 10, 22, 22); }catch(e){} }
    doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.text(C.name, logo ? 40 : 14, 17);
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.text(doc.splitTextToSize(C.address, 120), logo ? 40 : 14, 22); doc.text(C.contact, logo ? 40 : 14, 30);
    doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.text('SALES INVOICE', 196, 17, { align:'right' });
    doc.setLineWidth(.4); doc.line(14, 35, 196, 35);
    doc.setFontSize(10); doc.setFont('helvetica','bold'); doc.text('Invoice No:', 14, 43); doc.text('Date:', 14, 49); doc.text('Sold by:', 14, 55);
    doc.setFont('helvetica','normal'); doc.text(String(s.invoiceNo||'-'), 40, 43); doc.text(date.toLocaleDateString('en-IN'), 40, 49); doc.text(String(s.managerName||'-') + ' (Authorised Manager)', 40, 55);
    const c = s.customer || {};
    doc.setFont('helvetica','bold'); doc.text('Customer', 120, 43); doc.setFont('helvetica','normal');
    doc.text(String(c.full || s.customerName || '-'), 120, 49); doc.text('Mobile: ' + (c.mobile || '-'), 120, 55); doc.text('Aadhaar: ' + Aadhaar.mask(c.aadhaar), 120, 61);
    doc.autoTable({ startY: 68, head: [['#','Product','Bags','Qty (Qtl)','Rate (Rs./Qtl)','Amount (Rs.)']],
      body: [[1, s.product, s.bags, Number(s.qty).toFixed(2), Number(s.sellRate).toLocaleString('en-IN',{minimumFractionDigits:2}), Number(s.amount).toLocaleString('en-IN',{minimumFractionDigits:2})]],
      theme:'grid', headStyles:{ fillColor:[10,107,58] }, styles:{ fontSize:9.5 }, columnStyles:{ 0:{cellWidth:10}, 2:{halign:'right'}, 3:{halign:'right'}, 4:{halign:'right'}, 5:{halign:'right'} } });
    let y = doc.lastAutoTable.finalY + 8;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.text('Total: ' + Fmt.rs(s.amount), 196, y, { align:'right' });
    doc.setFont('helvetica','normal'); doc.setFontSize(9.5); y += 7; doc.text(doc.splitTextToSize('Amount in words: ' + Words.inr(s.amount), 182), 14, y);
    y += 12; doc.setFontSize(8); doc.setTextColor(90);
    doc.text(doc.splitTextToSize('Bag QR codes (traceability): ' + (s.bagCodes||[]).map(Fmt.short).join(', '), 182), 14, y);
    y += 14; doc.text(doc.splitTextToSize("The customer has consented to the Aadhaar number being recorded for this purchase record. Only the last 4 digits are printed on this invoice.", 182), 14, y);
    doc.setTextColor(0); doc.setFontSize(9); doc.line(140, 262, 196, 262); doc.text('Authorised Signature', 168, 267, { align:'center' });
    doc.setFontSize(7.5); doc.setTextColor(120); doc.text('Computer-generated invoice — ' + C.name, 105, 285, { align:'center' });
    return doc;
  }
  static async download(s){ const d = await InvoiceService.build(s); d.save('Invoice-' + String(s.invoiceNo||'PW').replace(/\//g,'-') + '.pdf'); }
  static async print(s){
    const d = await InvoiceService.build(s); d.autoPrint();
    const url = d.output('bloburl'); const w = window.open(url, '_blank');
    if(!w) InvoiceService.download(s);
  }
}

/* ---------------------------- REPORTS ---------------------------- */
/** Every report is one plain object: {title, subtitle, summary:[[label,value]], tables:[{name, head, rows}]}.
 *  The same object feeds the on-screen preview, the PDF and the Excel file. */
class ReportService {
  constructor(app){ this.app = app; }
  static presets(){
    const n = new Date(), y = n.getFullYear(), m = n.getMonth(), k = Fmt.key, fy = Fmt.fy(n).start;
    return {
      thisMonth: { label:'This month', from: k(new Date(y,m,1)), to: k(new Date(y,m+1,0)) },
      lastMonth: { label:'Last month', from: k(new Date(y,m-1,1)), to: k(new Date(y,m,0)) },
      fy: { label:'This financial year', from: fy + '-04-01', to: (fy+1) + '-03-31' },
      all: { label:'All time', from: '', to: '' }
    };
  }
  _in(t, from, to){ const d = Fmt.ts(t); if(!d) return false; const k = Fmt.key(d); return (!from || k >= from) && (!to || k <= to); }
  _before(t, from){ const d = Fmt.ts(t); return !!from && !!d && Fmt.key(d) < from; }
  _label(from, to){ return (from || to) ? `${from || 'start'} to ${to || 'today'}` : 'All time'; }
  _ledgerRows(entries, from, to, withManager){
    const sorted = entries.slice().sort((a,b) => ((a.createdAt&&a.createdAt.seconds)||0) - ((b.createdAt&&b.createdAt.seconds)||0));
    let bal = sorted.filter(e => this._before(e.createdAt, from)).reduce((a,e) => a + Number(e.amount||0), 0); const opening = Money.r2(bal);
    const rows = sorted.filter(e => this._in(e.createdAt, from, to)).map(e => { bal += Number(e.amount||0);
      return [Fmt.dateTime(e.createdAt), ...(withManager ? [e.managerName||''] : []), e.type, e.note||'', e.amount < 0 ? Money.r2(-e.amount) : '', e.amount > 0 ? Money.r2(e.amount) : '', withManager ? '' : Money.r2(bal)]; });
    return { opening, rows, closing: Money.r2(bal) };
  }
  forManager(managerId, from, to){
    const st = this.app.store, m = st.users.find(u => u.id === managerId) || (this.app.currentUser.uid === managerId ? this.app.currentUser : { name:'Manager' });
    const led = st.ledger.filter(e => e.managerId === managerId), L = this._ledgerRows(led, from, to, false);
    const sum = t => led.filter(e => this._in(e.createdAt, from, to) && e.type === t).reduce((a,e) => a + Number(e.amount||0), 0);
    const sales = Fmt.sortNew(st.sales.filter(s => s.managerId === managerId && this._in(s.createdAt, from, to)));
    const orders = Fmt.sortNew(st.orders.filter(o => o.managerId === managerId && this._in(o.createdAt, from, to)));
    const bags = st.bags.filter(b => b.managerId === managerId), by = {};
    bags.forEach(b => { const r = by[b.product] = by[b.product] || { issued:0, stock:0, sold:0, kg:0 }; r[b.status] = (r[b.status]||0) + 1; if(b.status === 'stock') r.kg += Number(b.weightKg||0); });
    st.orders.filter(o => o.managerId === managerId && OrderCalc.left(o) > 0).forEach(o => { const r = by[o.product] = by[o.product] || { issued:0, stock:0, sold:0, kg:0 }; r.issued += OrderCalc.left(o); });
    const tot = k => sales.reduce((a,s) => a + Number(s[k]||0), 0);
    return { title: 'Manager Consolidated Report', subtitle: `${m.name} — ${this._label(from,to)}`, file: 'Manager-' + (m.name||'').replace(/\s+/g,'-'),
      summary: [['Opening wallet balance', Fmt.inr(L.opening)], ['Recharges received', Fmt.inr(sum('recharge'))], ['Goods purchased', Fmt.inr(-sum('goods'))], [`Service fee (${PW_RULES.FEE_PCT}%)`, Fmt.inr(-sum('fee'))],
        [`Profit share paid (${PW_RULES.SHARE_PCT}%)`, Fmt.inr(-sum('profit_share'))], ['Closing wallet balance', Fmt.inr(L.closing)], ['Sales (invoiced)', Fmt.inr(tot('amount'))], ['Cost of goods sold', Fmt.inr(tot('costAmount'))],
        ['Gross profit', Fmt.inr(tot('profit'))], ['Net profit after admin share', Fmt.inr(tot('profit') - tot('profitShare'))], ['Bags in stock now', String(bags.filter(b => b.status === 'stock').length)], ['Bags sold in period', String(sales.reduce((a,s) => a + Number(s.bags||0), 0))]],
      tables: [
        { name:'Wallet ledger', head:['Date','Type','Details','Debit (Rs.)','Credit (Rs.)','Balance (Rs.)'], rows: L.rows.map(r => [r[0],r[1],r[2],r[3],r[4],r[5]]) },
        { name:'Orders / requests', head:['Date','Product','Bags','Qtl','Goods (Rs.)','Fee (Rs.)','Status'], rows: orders.map(o => [Fmt.date(o.createdAt), o.product, o.bags||'-', o.qty||'-', o.baseAmount||o.totalAmount||'', o.feeAmount||'', o.status]) },
        { name:'Stock by product (now)', head:['Product','Awaiting scan (bags)','In stock (bags)','In stock (Qtl)','Sold (bags)'], rows: Object.keys(by).map(p => [p, by[p].issued, by[p].stock, Money.r2(by[p].kg/100), by[p].sold]) },
        { name:'Sales', head:['Invoice','Date','Customer','Product','Bags','Qtl','Rate/Qtl','Amount','Cost','Profit','Admin share'], rows: sales.map(s => [s.invoiceNo||'-', Fmt.date(s.createdAt), s.customerName||'-', s.product, s.bags||'-', s.qty, s.sellRate, s.amount||'', s.costAmount||'', s.profit, s.profitShare]) }
      ] };
  }
  forAdmin(from, to){
    const st = this.app.store, ents = st.ledger.filter(e => this._in(e.createdAt, from, to));
    const sum = (t, k) => ents.filter(e => e.type === t).reduce((a,e) => a + Number(e[k||'amount']||0), 0);
    const sales = Fmt.sortNew(st.sales.filter(s => this._in(s.createdAt, from, to)));
    const mgrs = st.users.filter(u => u.role === 'manager');
    const mrows = mgrs.map(m => { const ms = sales.filter(s => s.managerId === m.id), mb = st.bags.filter(b => b.managerId === m.id);
      return [m.name, m.mobile||'', Money.r2(this.app.wallet.balance(m.id)), OrderCalc.pending(st.orders, m.id), mb.filter(b => b.status === 'stock').length, mb.filter(b => b.status === 'sold').length,
        Money.r2(ms.reduce((a,s) => a + Number(s.amount||0),0)), Money.r2(ms.reduce((a,s) => a + Number(s.profit||0),0)), Money.r2(ms.reduce((a,s) => a + Number(s.profitShare||0),0))]; });
    const bags = {}; st.bags.forEach(b => { const r = bags[b.product] = bags[b.product] || { issued:0, stock:0, sold:0 }; r[b.status]++; });
    st.orders.filter(o => OrderCalc.left(o) > 0).forEach(o => { const r = bags[o.product] = bags[o.product] || { issued:0, stock:0, sold:0 }; r.issued += OrderCalc.left(o); });
    const fee = sum('fee','adminCredit'), share = sum('profit_share','adminCredit');
    return { title: 'Admin Consolidated Report', subtitle: `Pacific Wisdom Agrotech — ${this._label(from,to)}`, file: 'Admin-Consolidated',
      summary: [['Cash received (manager recharges)', Fmt.inr(sum('recharge'))], ['Goods issued to managers', Fmt.inr(sum('goods','adminCredit'))], [`Service fee income (${PW_RULES.FEE_PCT}%)`, Fmt.inr(fee)], [`Profit share income (${PW_RULES.SHARE_PCT}%)`, Fmt.inr(share)],
        ['Total admin earnings (fee + share)', Fmt.inr(fee + share)], ['Managers', String(mgrs.length)], ['Total manager wallet balance', Fmt.inr(mgrs.reduce((a,m) => a + this.app.wallet.balance(m.id), 0))],
        ['Manager sales (invoiced)', Fmt.inr(sales.reduce((a,s) => a + Number(s.amount||0),0))], ['Manager gross profit', Fmt.inr(sales.reduce((a,s) => a + Number(s.profit||0),0))],
        ['Bags issued, awaiting manager scan', String(OrderCalc.pending(st.orders))], ['Bags in managers\' stock', String(st.bags.filter(b => b.status === 'stock').length)], ['Bags sold (all time)', String(st.bags.filter(b => b.status === 'sold').length)]],
      tables: [
        { name:'Managers overview', head:['Manager','Mobile','Wallet (Rs.)','Awaiting (bags)','In stock (bags)','Sold (bags)','Sales (Rs.)','Profit (Rs.)','Admin share (Rs.)'], rows: mrows },
        { name:'Bags by product', head:['Product','Awaiting manager scan','In managers\' stock','Sold'], rows: Object.keys(bags).map(p => [p, bags[p].issued, bags[p].stock, bags[p].sold]) },
        { name:'All transactions', head:['Date','Manager','Type','Details','Debit (Rs.)','Credit (Rs.)'], rows: this._ledgerRows(st.ledger, from, to, true).rows.map(r => r.slice(0,6)) },
        { name:'All sales', head:['Invoice','Date','Manager','Customer','Product','Bags','Qtl','Amount','Profit','Admin share'], rows: sales.map(s => [s.invoiceNo||'-', Fmt.date(s.createdAt), s.managerName, s.customerName||'-', s.product, s.bags||'-', s.qty, s.amount||'', s.profit, s.profitShare]) }
      ] };
  }
  html(r){
    return `<div class="card" style="margin-bottom:14px"><div class="section-title">${Fmt.esc(r.title)}</div><p class="muted" style="margin:0 0 10px">${Fmt.esc(r.subtitle)}</p>
      <div class="kv-grid">${r.summary.map(([a,b]) => `<div class="kv"><span>${Fmt.esc(a)}</span><b>${Fmt.esc(b)}</b></div>`).join('')}</div></div>` +
      r.tables.map(t => `<div class="card" style="margin-bottom:14px"><div class="section-title">${Fmt.esc(t.name)}</div><div class="table-wrap"><table><thead><tr>${t.head.map(h => `<th>${Fmt.esc(h)}</th>`).join('')}</tr></thead><tbody>${
        t.rows.length ? t.rows.map(row => `<tr>${row.map(c => `<td>${Fmt.esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${t.head.length}" class="muted">No records</td></tr>`}</tbody></table></div></div>`).join('');
  }
  pdf(r){
    const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
    doc.setFontSize(15); doc.text(PW_RULES.COMPANY.name, 14, 14); doc.setFontSize(12); doc.text(r.title, 14, 21); doc.setFontSize(9); doc.setTextColor(90); doc.text(r.subtitle + '   |   Generated ' + new Date().toLocaleString('en-IN'), 14, 26); doc.setTextColor(0);
    doc.autoTable({ startY: 30, head: [['Summary','Value']], body: r.summary, theme:'grid', headStyles:{ fillColor:[10,107,58] }, styles:{ fontSize:9 }, columnStyles:{ 0:{cellWidth:90} }, tableWidth: 150 });
    r.tables.forEach(t => {
      let y = doc.lastAutoTable.finalY + 10; if(y > 180){ doc.addPage(); y = 16; }
      doc.setFontSize(10); doc.setFont('helvetica','bold'); doc.text(t.name, 14, y); doc.setFont('helvetica','normal');
      doc.autoTable({ startY: y + 2, head: [t.head], body: t.rows.length ? t.rows : [['No records']], theme:'striped', headStyles:{ fillColor:[10,107,58] }, styles:{ fontSize:7.5 }, margin:{ left:14, right:14 } });
    });
    return doc;
  }
  excel(r){
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[r.title],[r.subtitle],[], ...r.summary]), 'Summary');
    r.tables.forEach(t => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([t.head, ...t.rows]), t.name.replace(/[\\/?*\[\]:]/g,'').slice(0,31)));
    return wb;
  }
  download(r, kind){
    const name = `PW-${r.file}-${Fmt.today()}`;
    if(kind === 'pdf') this.pdf(r).save(name + '.pdf'); else XLSX.writeFile(this.excel(r), name + '.xlsx');
  }
}
