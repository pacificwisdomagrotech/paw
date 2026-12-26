/* -------------------------- 3. DATA STORE (v2: role-scoped) -------------------------- */

/** Single source of truth for Firestore data. Admin listens to everything; a manager only
 *  listens to documents carrying his own managerId — so he can never even download
 *  another manager's wallet, bags or sales. */
class DataStore {
  constructor(fb, notifications, activity){
    this.fb = fb; this.notifications = notifications; this.activity = activity;
    this.products = []; this.enquiries = []; this.orders = []; this.sales = [];
    this.farmers = []; this.customers = []; this.inventory = []; this.users = [];
    this.activityLog = []; this.farmerPurchases = [];
    this.cmsNotices = []; this.cmsBanners = []; this.cmsEvents = [];
    this.bags = []; this.ledger = []; this.recharges = [];
    this._onChange = null;
    this.onNewOrder = null;   // admin: a manager's new request arrived
    this.onNewSale = null;    // admin: a manager recorded a sale
  }
  onChange(cb){ this._onChange = cb; }
  _notifyIfRelevant(pages){ if(this._onChange) this._onChange(pages); }
  managers(){ return this.users.filter(u => u.role === 'manager'); }
  bagsOf(managerId, status){ return this.bags.filter(b => b.managerId === managerId && (!status || b.status === status)); }

  attach(currentUser){
    const db = this.fb.db, isAdmin = currentUser.role === 'admin', uid = currentUser.uid;
    const arr = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
    const listen = (q, cb) => q.onSnapshot(cb, e => console.warn('Listener blocked:', e.code));
    const scoped = name => isAdmin ? db.collection(name) : db.collection(name).where('managerId', '==', uid);
    const seen = {};   // remembers each order/recharge status so we only notify on real changes

    listen(db.collection('products'), s => { this.products = arr(s); this._notifyIfRelevant(['products','dashboard','orders','sales','stock','bags']); });
    listen(db.collection('enquiries'), s => {
      const prev = this.enquiries.length; this.enquiries = Fmt.sortNew(arr(s));
      if(prev && this.enquiries.length > prev && SettingsStore.get('notifEnquiry', true)) this.notifications.push('New enquiry received', (this.enquiries[0].customerName||'') + ' — ' + (this.enquiries[0].product||''));
      this._notifyIfRelevant(['enquiries','dashboard']);
    });

    listen(scoped('orders'), s => {
      this.orders = Fmt.sortNew(arr(s));
      this.orders.forEach(o => {
        const was = seen['o'+o.id], first = was === undefined; seen['o'+o.id] = o.status;
        if(first && !this._ordersReady) return;
        if(isAdmin && (first || was !== o.status) && o.status === 'requested'){
          if(SettingsStore.get('notifOrder', true)) this.notifications.push('New stock request', `${o.managerName}: ${o.product} × ${o.bags||o.qty} ${o.bags?'bags':'qtl'}`);
          if(this.onNewOrder) this.onNewOrder(o);
        }
        if(!isAdmin && !first && was !== o.status) this.notifications.push('Request ' + o.status, `${o.product}: now ${o.status}`);
      });
      this._ordersReady = true; this._notifyIfRelevant(['orders','dashboard','wallet','stock','reports']);
    });

    listen(scoped('sales'), s => {
      const prev = this.sales.length; this.sales = Fmt.sortNew(arr(s));
      if(prev && this.sales.length > prev && isAdmin && this.sales[0].profitShare > 0){
        this.notifications.push('New sale recorded', `${this.sales[0].managerName} — ${this.sales[0].invoiceNo||''} — your share ₹${Number(this.sales[0].profitShare).toLocaleString('en-IN')}`);
        if(this.onNewSale) this.onNewSale(this.sales[0]);
      }
      this._notifyIfRelevant(['sales','dashboard','reports','managers','users']);
    });

    listen(scoped('bags'), s => { this.bags = arr(s); this._notifyIfRelevant(['stock','bags','dashboard','orders','sales','users','reports']); });
    listen(scoped('ledger'), s => { this.ledger = Fmt.sortNew(arr(s)); this._notifyIfRelevant(['wallet','dashboard','orders','users','reports']); });
    listen(scoped('recharges'), s => {
      this.recharges = Fmt.sortNew(arr(s));
      this.recharges.forEach(r => {
        const was = seen['r'+r.id], first = was === undefined; seen['r'+r.id] = r.status;
        if(first && !this._rcReady) return;
        if(isAdmin && first && r.status === 'pending') this.notifications.push('Wallet recharge to confirm', `${r.managerName}: ₹${Number(r.amount).toLocaleString('en-IN')} (Ref ${r.utr||'-'})`);
        if(!isAdmin && !first && was !== r.status) this.notifications.push('Recharge ' + r.status, `₹${Number(r.amount).toLocaleString('en-IN')}`);
      });
      this._rcReady = true; this._notifyIfRelevant(['wallet','dashboard']);
    });

    if(!isAdmin) return;   // everything below is admin-only data
    listen(db.collection('farmers'), s => { this.farmers = arr(s); this._notifyIfRelevant(['farmers','purchases']); });
    listen(db.collection('customers'), s => { this.customers = arr(s); this._notifyIfRelevant(['customers']); });
    listen(db.collection('inventory'), s => { this.inventory = arr(s); this._notifyIfRelevant(['inventory','dashboard','purchases']); });
    listen(db.collection('farmerPurchases'), s => { this.farmerPurchases = Fmt.sortNew(arr(s)); this._notifyIfRelevant(['purchases']); });
    listen(db.collection('users'), s => { this.users = arr(s); this._notifyIfRelevant(['users','dashboard','wallet','reports','bags']); });
    listen(db.collection('cms_notices').orderBy('order','asc'), s => { this.cmsNotices = arr(s); this._notifyIfRelevant(['website']); });
    listen(db.collection('cms_banners').orderBy('order','asc'), s => { this.cmsBanners = arr(s); this._notifyIfRelevant(['website']); });
    listen(db.collection('cms_events').orderBy('order','asc'), s => { this.cmsEvents = arr(s); this._notifyIfRelevant(['website']); });
    listen(db.collection('activity').orderBy('at','desc').limit(200), s => {
      const prev = this.activityLog.length; this.activityLog = arr(s);
      if(prev && this.activityLog.length > prev && this.activityLog[0].type === 'login' && SettingsStore.get('notifLogin', true) && this.activityLog[0].uid !== currentUser.uid)
        this.notifications.push('Login activity', this.activityLog[0].message);
      this._notifyIfRelevant(['activity']);
    });
  }
}

/** Writes a row to the activity collection; DataStore listens and displays it. */
class ActivityLogger {
  constructor(fb, getUser){ this.fb = fb; this.getUser = getUser; }
  async log(type, message){
    const user = this.getUser();
    try{
      await this.fb.db.collection('activity').add({
        type, message, uid: user ? user.uid : null, user: user ? user.name : 'unknown',
        at: firebase.firestore.FieldValue.serverTimestamp()
      });
    }catch(e){ /* managers may not be allowed to write the audit log; never block their work on it */ }
  }
}
