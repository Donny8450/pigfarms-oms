import { useState, useEffect, useCallback } from "react";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const DEFAULT_PIN = "1234";
const STORAGE_KEYS = { orders: "pf:orders", inventory: "pf:inventory", customers: "pf:customers", pin: "pf:pin" };

const STATUS_FLOW = ["Pending", "Confirmed", "Ready for Pickup", "Delivered"];
const STATUS_META = {
  Pending:          { bg: "#FFF8E1", text: "#F57F17", dot: "#FFC107", icon: "⏳" },
  Confirmed:        { bg: "#E3F2FD", text: "#1565C0", dot: "#2196F3", icon: "✅" },
  "Ready for Pickup": { bg: "#E8F5E9", text: "#2E7D32", dot: "#4CAF50", icon: "🚚" },
  Delivered:        { bg: "#ECEFF1", text: "#455A64", dot: "#90A4AE", icon: "🏁" },
  Cancelled:        { bg: "#FFEBEE", text: "#C62828", dot: "#EF5350", icon: "✕"  },
};

const REGIONS = ["Greater Accra","Ashanti","Western","Central","Eastern","Northern","Upper East","Upper West","Volta","Bono","Ahafo","Bono East","North East","Savannah","Oti","Western North"];

const SAMPLE_ORDERS = [
  { id:"PF-001", customerId:"C001", customer:"Kwame Asante", phone:"0244123456", location:"Accra, Greater Accra", qty:3, weight:"85kg avg", price:850, status:"Delivered",  date:"2026-05-10", type:"Live",        notes:"Delivered on time" },
  { id:"PF-002", customerId:"C002", customer:"Abena Mensah",  phone:"0554987321", location:"Kumasi, Ashanti",     qty:5, weight:"90kg avg", price:900, status:"Ready for Pickup", date:"2026-05-20", type:"Live",   notes:"Will collect Saturday" },
  { id:"PF-003", customerId:"C003", customer:"Kofi Boateng",  phone:"0201445566", location:"Takoradi, Western",   qty:2, weight:"75kg avg", price:780, status:"Confirmed",   date:"2026-05-22", type:"Slaughtered", notes:"Needs slaughter + delivery" },
  { id:"PF-004", customerId:"C004", customer:"Ama Darko",     phone:"0261776655", location:"Tamale, Northern",    qty:10,weight:"88kg avg", price:880, status:"Pending",     date:"2026-05-22", type:"Live",        notes:"Bulk order for restaurant" },
  { id:"PF-005", customerId:"C001", customer:"Kwame Asante",  phone:"0244123456", location:"Accra, Greater Accra",qty:1, weight:"70kg avg", price:720, status:"Cancelled",   date:"2026-05-18", type:"Live",        notes:"Changed mind" },
];
const SAMPLE_CUSTOMERS = [
  { id:"C001", name:"Kwame Asante",  phone:"0244123456", location:"Accra, Greater Accra",   totalOrders:2, notes:"Regular buyer, prefers live pigs" },
  { id:"C002", name:"Abena Mensah",  phone:"0554987321", location:"Kumasi, Ashanti",         totalOrders:1, notes:"Bulk buyer for chop bar" },
  { id:"C003", name:"Kofi Boateng",  phone:"0201445566", location:"Takoradi, Western",       totalOrders:1, notes:"Wants slaughtered only" },
  { id:"C004", name:"Ama Darko",     phone:"0261776655", location:"Tamale, Northern",        totalOrders:1, notes:"Restaurant owner" },
];
const SAMPLE_INV = { available: 47, reserved: 8, sold: 23 };

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const genId = (prefix, list) => `${prefix}-${String(list.length + 1).padStart(3,"0")}`;
const today = () => new Date().toISOString().split("T")[0];
const currency = n => `GH₵ ${Number(n).toLocaleString()}`;
const pctOf = (v, t) => t > 0 ? ((v/t)*100).toFixed(0) : 0;

async function load(key, fallback) {
  try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : fallback; }
  catch { return fallback; }
}
async function save(key, val) {
  try { await window.storage.set(key, JSON.stringify(val)); } catch {}
}

// ─── UI ATOMS ─────────────────────────────────────────────────────────────────
const Badge = ({ status }) => {
  const s = STATUS_META[status] || STATUS_META.Pending;
  return (
    <span style={{ background:s.bg, color:s.text, padding:"3px 10px", borderRadius:20,
      fontSize:11, fontWeight:700, display:"inline-flex", alignItems:"center", gap:4, whiteSpace:"nowrap" }}>
      <span style={{ width:6, height:6, borderRadius:"50%", background:s.dot }} /> {status}
    </span>
  );
};

const Toast = ({ msg, color }) => (
  <div style={{ position:"fixed", top:16, left:"50%", transform:"translateX(-50%)", background:color,
    color:"#fff", padding:"11px 22px", borderRadius:12, fontWeight:700, zIndex:9999,
    boxShadow:"0 6px 24px rgba(0,0,0,0.22)", fontSize:13, whiteSpace:"nowrap", animation:"fadeIn .2s" }}>
    {msg}
  </div>
);

const Input = ({ label, ...props }) => (
  <div style={{ marginBottom:12 }}>
    {label && <label style={{ fontSize:11, fontWeight:700, color:"#6B7B6E", display:"block", marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>{label}</label>}
    <input {...props} style={{ width:"100%", padding:"10px 13px", border:"1.5px solid #D8E4D4",
      borderRadius:10, fontSize:14, background:"#FAFCFA", outline:"none", boxSizing:"border-box",
      fontFamily:"inherit", color:"#1C2B1E", ...props.style }} />
  </div>
);

const Select = ({ label, children, ...props }) => (
  <div style={{ marginBottom:12 }}>
    {label && <label style={{ fontSize:11, fontWeight:700, color:"#6B7B6E", display:"block", marginBottom:4, textTransform:"uppercase", letterSpacing:.5 }}>{label}</label>}
    <select {...props} style={{ width:"100%", padding:"10px 13px", border:"1.5px solid #D8E4D4",
      borderRadius:10, fontSize:14, background:"#FAFCFA", outline:"none", boxSizing:"border-box",
      fontFamily:"inherit", color:"#1C2B1E", ...props.style }}>{children}</select>
  </div>
);

const Btn = ({ children, variant="primary", small, ...props }) => {
  const styles = {
    primary:   { background:"#2A5C1B", color:"#fff", border:"none" },
    secondary: { background:"#EAF0E7", color:"#2A5C1B", border:"none" },
    danger:    { background:"#C62828", color:"#fff", border:"none" },
    ghost:     { background:"transparent", color:"#6B7B6E", border:"1.5px solid #D8E4D4" },
  };
  return (
    <button {...props} style={{ ...styles[variant], padding: small ? "7px 14px" : "10px 20px",
      borderRadius:10, fontWeight:700, cursor:"pointer", fontSize: small ? 12 : 13,
      fontFamily:"inherit", transition:"opacity .15s", ...props.style }}
      onMouseOver={e=>e.currentTarget.style.opacity=".85"}
      onMouseOut={e=>e.currentTarget.style.opacity="1"}>
      {children}
    </button>
  );
};

const StatCard = ({ icon, label, value, sub, accent }) => (
  <div style={{ background:"#fff", borderRadius:16, padding:"18px 20px",
    boxShadow:"0 2px 12px rgba(42,92,27,.07)", borderLeft:`4px solid ${accent}`, flex:1, minWidth:130 }}>
    <div style={{ fontSize:24, marginBottom:4 }}>{icon}</div>
    <div style={{ fontSize:24, fontWeight:800, color:"#1C2B1E", lineHeight:1 }}>{value}</div>
    <div style={{ fontSize:12, fontWeight:700, color:"#4A6B3C", marginTop:3 }}>{label}</div>
    {sub && <div style={{ fontSize:11, color:"#9EAD9B", marginTop:2 }}>{sub}</div>}
  </div>
);

// ─── MODAL ────────────────────────────────────────────────────────────────────
const Modal = ({ title, onClose, children }) => (
  <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.45)", zIndex:1000,
    display:"flex", alignItems:"flex-end", justifyContent:"center" }}
    onClick={e=>{ if(e.target===e.currentTarget) onClose(); }}>
    <div style={{ background:"#fff", borderRadius:"20px 20px 0 0", width:"100%", maxWidth:520,
      maxHeight:"90vh", overflowY:"auto", padding:"24px 20px 36px", animation:"slideUp .25s ease" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 }}>
        <div style={{ fontSize:16, fontWeight:800, color:"#1C2B1E" }}>{title}</div>
        <button onClick={onClose} style={{ background:"#EAF0E7", border:"none", borderRadius:8,
          padding:"6px 12px", cursor:"pointer", fontWeight:700, fontSize:14, color:"#4A6B3C" }}>✕</button>
      </div>
      {children}
    </div>
  </div>
);

// ─── PIN LOCK ─────────────────────────────────────────────────────────────────
const PinLock = ({ onUnlock }) => {
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(false);
  const [storedPin, setStoredPin] = useState(DEFAULT_PIN);

  useEffect(() => { load(STORAGE_KEYS.pin, DEFAULT_PIN).then(setStoredPin); }, []);

  const tap = d => {
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      if (next === storedPin) { onUnlock(); }
      else { setShake(true); setTimeout(() => { setShake(false); setPin(""); }, 600); }
    }
  };

  return (
    <div style={{ minHeight:"100vh", background:"linear-gradient(160deg,#1C3A10 0%,#2A5C1B 50%,#4A8C2A 100%)",
      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:24 }}>
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}`}</style>
      <div style={{ fontSize:48, marginBottom:8 }}>🐷</div>
      <div style={{ fontSize:22, fontWeight:800, color:"#fff", marginBottom:4, fontFamily:"'Sora',sans-serif" }}>PigFarm OMS</div>
      <div style={{ fontSize:13, color:"rgba(255,255,255,.6)", marginBottom:40 }}>Enter your PIN to continue</div>
      <div style={{ display:"flex", gap:12, marginBottom:36, animation: shake ? "shake .5s" : "none" }}>
        {[0,1,2,3].map(i => (
          <div key={i} style={{ width:16, height:16, borderRadius:"50%",
            background: pin.length > i ? "#A8E06A" : "rgba(255,255,255,.25)",
            transition:"background .15s", border:"2px solid rgba(255,255,255,.4)" }} />
        ))}
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, width:240 }}>
        {[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map((d,i) => (
          <button key={i} onClick={() => d === "⌫" ? setPin(p=>p.slice(0,-1)) : d !== "" && tap(String(d))}
            style={{ height:64, borderRadius:14, background: d==="" ? "transparent" : "rgba(255,255,255,.12)",
              border:"none", color:"#fff", fontSize:22, fontWeight:700, cursor: d==="" ? "default" : "pointer",
              fontFamily:"'Sora',sans-serif", transition:"background .15s",
              backdropFilter:"blur(4px)" }}
            onMouseOver={e=>d!==""&&(e.currentTarget.style.background="rgba(255,255,255,.22)")}
            onMouseOut={e=>d!==""&&(e.currentTarget.style.background="rgba(255,255,255,.12)")}>
            {d}
          </button>
        ))}
      </div>
      <div style={{ marginTop:32, fontSize:11, color:"rgba(255,255,255,.4)" }}>Default PIN: 1234</div>
    </div>
  );
};

// ─── ORDER FORM ───────────────────────────────────────────────────────────────
const OrderForm = ({ customers, onSave, onClose, inventory }) => {
  const [f, setF] = useState({ customerId:"", customer:"", phone:"", location:"", qty:1, weight:"", price:"", type:"Live", notes:"" });
  const [useExisting, setUseExisting] = useState(false);
  const set = (k,v) => setF(p=>({...p,[k]:v}));

  const pickCustomer = id => {
    const c = customers.find(x=>x.id===id);
    if(c) { setF(p=>({...p, customerId:c.id, customer:c.name, phone:c.phone, location:c.location})); }
  };

  const submit = () => {
    if(!f.customer||!f.phone||!f.location||!f.price) return alert("Fill all required fields (*)");
    if(Number(f.qty) > inventory.available) return alert(`Only ${inventory.available} pigs available`);
    onSave({ ...f, qty:Number(f.qty), price:Number(f.price) });
  };

  return (
    <Modal title="📝 New Order" onClose={onClose}>
      <div style={{ display:"flex", gap:8, marginBottom:16 }}>
        <Btn variant={useExisting?"secondary":"primary"} small onClick={()=>setUseExisting(false)}>New Customer</Btn>
        <Btn variant={useExisting?"primary":"secondary"} small onClick={()=>setUseExisting(true)}>Existing Customer</Btn>
      </div>
      {useExisting ? (
        <Select label="Select Customer *" value={f.customerId} onChange={e=>pickCustomer(e.target.value)}>
          <option value="">-- Choose --</option>
          {customers.map(c=><option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
        </Select>
      ) : (
        <>
          <Input label="Customer Name *" placeholder="e.g. Kwame Asante" value={f.customer} onChange={e=>set("customer",e.target.value)} />
          <Input label="Phone *" placeholder="e.g. 0244123456" value={f.phone} onChange={e=>set("phone",e.target.value)} />
        </>
      )}
      <Input label="Location *" placeholder="e.g. Accra, Greater Accra" value={f.location} onChange={e=>set("location",e.target.value)} />
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        <Input label={`Qty (max ${inventory.available})`} type="number" min={1} max={inventory.available} value={f.qty} onChange={e=>set("qty",e.target.value)} />
        <Input label="Price/pig (GH₵) *" type="number" placeholder="850" value={f.price} onChange={e=>set("price",e.target.value)} />
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
        <Input label="Approx Weight" placeholder="85kg avg" value={f.weight} onChange={e=>set("weight",e.target.value)} />
        <Select label="Type" value={f.type} onChange={e=>set("type",e.target.value)}>
          <option>Live</option><option>Slaughtered</option>
        </Select>
      </div>
      <Input label="Notes" placeholder="Any special instructions" value={f.notes} onChange={e=>set("notes",e.target.value)} />
      <div style={{ background:"#EAF0E7", borderRadius:10, padding:"10px 14px", fontSize:12, color:"#4A6B3C", marginBottom:16, fontWeight:600 }}>
        💰 Order total: {f.price && f.qty ? currency(Number(f.price)*Number(f.qty)) : "—"}
      </div>
      <div style={{ display:"flex", gap:10 }}>
        <Btn onClick={submit} style={{ flex:1 }}>✓ Create Order</Btn>
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </Modal>
  );
};

// ─── ORDER DETAIL ─────────────────────────────────────────────────────────────
const OrderDetail = ({ order, onAdvance, onCancel, onClose }) => {
  const nextStatus = STATUS_FLOW[STATUS_FLOW.indexOf(order.status)+1];
  return (
    <Modal title={`Order ${order.id}`} onClose={onClose}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <Badge status={order.status} />
        <div style={{ fontWeight:800, fontSize:18, color:"#2A5C1B" }}>{currency(order.price*order.qty)}</div>
      </div>
      {[
        ["👤 Customer", order.customer],
        ["📞 Phone", order.phone],
        ["📍 Location", order.location],
        ["🐷 Quantity", `${order.qty} pig${order.qty>1?"s":""} (${order.type})`],
        ["⚖️ Weight", order.weight||"—"],
        ["💵 Price/pig", currency(order.price)],
        ["📅 Date", order.date],
        ["📝 Notes", order.notes||"—"],
      ].map(([l,v])=>(
        <div key={l} style={{ display:"flex", gap:8, padding:"8px 0", borderBottom:"1px solid #EAF0E7", fontSize:13 }}>
          <span style={{ color:"#6B7B6E", minWidth:110, fontWeight:600 }}>{l}</span>
          <span style={{ color:"#1C2B1E", fontWeight:500 }}>{v}</span>
        </div>
      ))}
      {order.status!=="Delivered" && order.status!=="Cancelled" && (
        <div style={{ display:"flex", gap:10, marginTop:20 }}>
          {nextStatus && <Btn onClick={()=>onAdvance(order.id)} style={{ flex:1 }}>▶ Mark as {nextStatus}</Btn>}
          <Btn variant="danger" onClick={()=>onCancel(order.id)}>Cancel Order</Btn>
        </div>
      )}
    </Modal>
  );
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [locked, setLocked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("dashboard");
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState(SAMPLE_INV);
  const [customers, setCustomers] = useState([]);
  const [toast, setToast] = useState(null);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [showCustForm, setShowCustForm] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [filterStatus, setFilterStatus] = useState("All");
  const [search, setSearch] = useState("");
  const [custForm, setCustForm] = useState({ name:"", phone:"", location:"", notes:"" });
  const [addStock, setAddStock] = useState("");

  // Load persisted data
  useEffect(() => {
    Promise.all([
      load(STORAGE_KEYS.orders, SAMPLE_ORDERS),
      load(STORAGE_KEYS.inventory, SAMPLE_INV),
      load(STORAGE_KEYS.customers, SAMPLE_CUSTOMERS),
    ]).then(([o,inv,c]) => {
      setOrders(o); setInventory(inv); setCustomers(c); setLoading(false);
    });
  }, []);

  const showToast = (msg, color="#2A5C1B") => {
    setToast({msg,color}); setTimeout(()=>setToast(null),3000);
  };

  const persistOrders = useCallback((o) => { setOrders(o); save(STORAGE_KEYS.orders,o); },[]);
  const persistInventory = useCallback((inv) => { setInventory(inv); save(STORAGE_KEYS.inventory,inv); },[]);
  const persistCustomers = useCallback((c) => { setCustomers(c); save(STORAGE_KEYS.customers,c); },[]);

  // Derived stats
  const delivered = orders.filter(o=>o.status==="Delivered");
  const revenue = delivered.reduce((s,o)=>s+o.price*o.qty,0);
  const statusCounts = STATUS_FLOW.reduce((a,s)=>({...a,[s]:orders.filter(o=>o.status===s).length}),{});
  const topCustomer = customers.map(c=>({ ...c, spent: orders.filter(o=>o.customerId===c.id&&o.status==="Delivered").reduce((s,o)=>s+o.price*o.qty,0) })).sort((a,b)=>b.spent-a.spent)[0];

  const filteredOrders = orders.filter(o=>
    (filterStatus==="All"||o.status===filterStatus) &&
    (o.customer.toLowerCase().includes(search.toLowerCase())||o.id.includes(search)||o.location.toLowerCase().includes(search.toLowerCase()))
  );

  const handleCreateOrder = (f) => {
    const newOrder = { ...f, id:genId("PF",orders), date:today(), status:"Pending" };
    const newOrders = [newOrder, ...orders];
    persistOrders(newOrders);
    const newInv = { ...inventory, available:inventory.available-f.qty, reserved:inventory.reserved+f.qty };
    persistInventory(newInv);
    // Update or create customer
    const existing = customers.find(c=>c.id===f.customerId||c.phone===f.phone);
    if(existing) {
      persistCustomers(customers.map(c=>c.id===existing.id?{...c,totalOrders:c.totalOrders+1}:c));
    } else {
      const newCust = { id:genId("C",customers), name:f.customer, phone:f.phone, location:f.location, totalOrders:1, notes:f.notes||"" };
      persistCustomers([newCust,...customers]);
    }
    setShowOrderForm(false);
    showToast(`Order ${newOrder.id} created ✓`);
  };

  const handleAdvance = (id) => {
    const updated = orders.map(o=>{
      if(o.id!==id) return o;
      const next = STATUS_FLOW[STATUS_FLOW.indexOf(o.status)+1];
      if(!next) return o;
      if(next==="Delivered") {
        persistInventory({ ...inventory, reserved:Math.max(0,inventory.reserved-o.qty), sold:inventory.sold+o.qty });
      }
      showToast(`${id} → ${next}`);
      return {...o,status:next};
    });
    persistOrders(updated);
    setSelectedOrder(null);
  };

  const handleCancel = (id) => {
    const o = orders.find(x=>x.id===id);
    if(!o||o.status==="Delivered") return;
    persistOrders(orders.map(x=>x.id===id?{...x,status:"Cancelled"}:x));
    if(o.status!=="Cancelled") persistInventory({...inventory,reserved:Math.max(0,inventory.reserved-o.qty),available:inventory.available+o.qty});
    showToast(`${id} cancelled`,"#C62828");
    setSelectedOrder(null);
  };

  const handleAddCustomer = () => {
    if(!custForm.name||!custForm.phone) return showToast("Name and phone required","#C62828");
    const c = { id:genId("C",customers), ...custForm, totalOrders:0 };
    persistCustomers([c,...customers]);
    setCustForm({name:"",phone:"",location:"",notes:""});
    setShowCustForm(false);
    showToast(`Customer ${c.name} added ✓`);
  };

  const handleAddStock = () => {
    const n = Number(addStock);
    if(n<1) return;
    persistInventory({...inventory, available:inventory.available+n});
    setAddStock("");
    showToast(`${n} pigs added to stock ✓`);
  };

  if(locked) return <PinLock onUnlock={()=>setLocked(false)} />;
  if(loading) return (
    <div style={{ minHeight:"100vh",background:"#F0F5ED",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:16 }}>
      <div style={{ fontSize:40 }}>🐷</div>
      <div style={{ fontWeight:700,color:"#4A6B3C" }}>Loading your farm data…</div>
    </div>
  );

  const TABS = [
    {id:"dashboard",icon:"📊",label:"Dashboard"},
    {id:"orders",icon:"📋",label:"Orders"},
    {id:"customers",icon:"👥",label:"Customers"},
    {id:"inventory",icon:"🐷",label:"Inventory"},
  ];

  return (
    <div style={{ fontFamily:"'Sora','Segoe UI',sans-serif", minHeight:"100vh", background:"#F0F5ED", color:"#1C2B1E", paddingBottom:80 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap');
        @keyframes slideUp{from{transform:translateY(60px);opacity:0}to{transform:translateY(0);opacity:1}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
        input:focus,select:focus{border-color:#4A8C2A!important;box-shadow:0 0 0 3px rgba(74,140,42,.12)}
      `}</style>

      {toast && <Toast msg={toast.msg} color={toast.color} />}

      {/* Header */}
      <div style={{ background:"linear-gradient(135deg,#1C3A10 0%,#2A5C1B 70%,#3A7A24 100%)", padding:"18px 18px 14px", position:"sticky", top:0, zIndex:100, boxShadow:"0 2px 12px rgba(0,0,0,.18)" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", maxWidth:560, margin:"0 auto" }}>
          <div>
            <div style={{ fontSize:18, fontWeight:800, color:"#fff", letterSpacing:-.3 }}>🐷 PigFarm OMS</div>
            <div style={{ fontSize:11, color:"rgba(255,255,255,.55)", marginTop:1 }}>Ghana · {inventory.available} pigs available</div>
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <Btn small onClick={()=>setShowOrderForm(true)} style={{ background:"#A8E06A", color:"#1C3A10", padding:"8px 14px" }}>+ Order</Btn>
            <button onClick={()=>setLocked(true)} style={{ background:"rgba(255,255,255,.15)", border:"none", color:"#fff", padding:"8px 12px", borderRadius:10, cursor:"pointer", fontSize:12, fontWeight:700 }}>🔒</button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth:560, margin:"0 auto", padding:"20px 16px" }}>

        {/* DASHBOARD */}
        {tab==="dashboard" && (
          <div style={{ animation:"fadeIn .3s" }}>
            <div style={{ fontSize:13, fontWeight:700, color:"#6B7B6E", marginBottom:12, textTransform:"uppercase", letterSpacing:.5 }}>Overview</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:20 }}>
              <StatCard icon="💰" label="Total Revenue" value={currency(revenue)} sub="Delivered orders" accent="#2A5C1B" />
              <StatCard icon="🐷" label="In Stock" value={inventory.available} sub="Ready to sell" accent="#4CAF50" />
              <StatCard icon="📦" label="Active Orders" value={(statusCounts.Pending||0)+(statusCounts.Confirmed||0)+(statusCounts["Ready for Pickup"]||0)} sub="Pending + Confirmed + Ready" accent="#FFC107" />
              <StatCard icon="🏁" label="Completed" value={statusCounts.Delivered||0} sub="Delivered orders" accent="#90A4AE" />
            </div>

            {/* Pipeline */}
            <div style={{ background:"#fff", borderRadius:16, padding:18, marginBottom:16, boxShadow:"0 2px 12px rgba(42,92,27,.07)" }}>
              <div style={{ fontWeight:800, fontSize:14, marginBottom:14, color:"#1C2B1E" }}>Order Pipeline</div>
              <div style={{ display:"flex", gap:0 }}>
                {STATUS_FLOW.map((s,i)=>{
                  const cnt = statusCounts[s]||0;
                  const m = STATUS_META[s];
                  return (
                    <div key={s} onClick={()=>{setFilterStatus(s);setTab("orders");}} style={{ flex:1, textAlign:"center", padding:"12px 4px", borderLeft: i>0?"1px solid #EAF0E7":"none", cursor:"pointer" }}>
                      <div style={{ fontSize:20 }}>{m.icon}</div>
                      <div style={{ fontSize:20, fontWeight:800, color:m.dot }}>{cnt}</div>
                      <div style={{ fontSize:10, color:"#9EAD9B", marginTop:2, fontWeight:600 }}>{s.split(" ")[0]}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Customer */}
            {topCustomer && topCustomer.spent > 0 && (
              <div style={{ background:"linear-gradient(135deg,#2A5C1B,#4A8C2A)", borderRadius:16, padding:18, marginBottom:16, color:"#fff" }}>
                <div style={{ fontSize:11, fontWeight:700, opacity:.7, marginBottom:6, textTransform:"uppercase", letterSpacing:.5 }}>⭐ Top Customer</div>
                <div style={{ fontWeight:800, fontSize:17 }}>{topCustomer.name}</div>
                <div style={{ fontSize:13, opacity:.75, marginTop:3 }}>{currency(topCustomer.spent)} total spent</div>
              </div>
            )}

            {/* Recent */}
            <div style={{ background:"#fff", borderRadius:16, padding:18, boxShadow:"0 2px 12px rgba(42,92,27,.07)" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
                <div style={{ fontWeight:800, fontSize:14 }}>Recent Orders</div>
                <button onClick={()=>setTab("orders")} style={{ background:"none", border:"none", color:"#4A8C2A", fontWeight:700, cursor:"pointer", fontSize:12 }}>See all →</button>
              </div>
              {orders.slice(0,4).map(o=>(
                <div key={o.id} onClick={()=>{setSelectedOrder(o);setTab("orders");}} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"11px 0", borderBottom:"1px solid #EAF0E7", cursor:"pointer" }}>
                  <div>
                    <div style={{ fontWeight:700, fontSize:13 }}>{o.customer} <span style={{ color:"#9EAD9B", fontWeight:400, fontSize:11 }}>{o.id}</span></div>
                    <div style={{ fontSize:11, color:"#9EAD9B", marginTop:2 }}>{o.qty} pig{o.qty>1?"s":""} · {o.location.split(",")[0]}</div>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <Badge status={o.status} />
                    <div style={{ fontSize:12, color:"#4A6B3C", fontWeight:700, marginTop:3 }}>{currency(o.price*o.qty)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab==="orders" && (
          <div style={{ animation:"fadeIn .3s" }}>
            <div style={{ display:"flex", gap:8, marginBottom:14 }}>
              <input placeholder="🔍 Search name, ID, location…" value={search} onChange={e=>setSearch(e.target.value)}
                style={{ flex:1, padding:"10px 14px", border:"1.5px solid #D8E4D4", borderRadius:12, fontSize:13, background:"#fff", outline:"none", fontFamily:"inherit" }} />
            </div>
            <div style={{ display:"flex", gap:6, marginBottom:16, overflowX:"auto", paddingBottom:4 }}>
              {["All",...STATUS_FLOW,"Cancelled"].map(s=>(
                <button key={s} onClick={()=>setFilterStatus(s)}
                  style={{ padding:"6px 12px", borderRadius:20, border:`2px solid ${filterStatus===s?"#2A5C1B":"#D8E4D4"}`,
                    background:filterStatus===s?"#2A5C1B":"#fff", color:filterStatus===s?"#fff":"#6B7B6E",
                    fontWeight:700, cursor:"pointer", fontSize:11, whiteSpace:"nowrap", fontFamily:"inherit" }}>
                  {s}
                </button>
              ))}
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {filteredOrders.length===0 && <div style={{ textAlign:"center", color:"#9EAD9B", padding:"48px 0", fontSize:14 }}>No orders found.</div>}
              {filteredOrders.map(o=>(
                <div key={o.id} onClick={()=>setSelectedOrder(o)}
                  style={{ background:"#fff", borderRadius:14, padding:"15px 16px", boxShadow:"0 2px 10px rgba(42,92,27,.06)", cursor:"pointer",
                    borderLeft:`4px solid ${STATUS_META[o.status]?.dot||"#ccc"}`, transition:"transform .15s" }}
                  onMouseOver={e=>e.currentTarget.style.transform="translateY(-1px)"}
                  onMouseOut={e=>e.currentTarget.style.transform="translateY(0)"}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:800, fontSize:14, color:"#1C2B1E" }}>{o.customer}</div>
                      <div style={{ fontSize:11, color:"#9EAD9B", marginTop:2 }}>{o.id} · {o.date}</div>
                      <div style={{ fontSize:12, color:"#6B7B6E", marginTop:5 }}>
                        🐷 {o.qty} {o.type} · 📍 {o.location.split(",")[0]}
                      </div>
                      {o.notes && <div style={{ fontSize:11, color:"#9EAD9B", marginTop:3, fontStyle:"italic" }}>"{o.notes}"</div>}
                    </div>
                    <div style={{ textAlign:"right", marginLeft:10 }}>
                      <Badge status={o.status} />
                      <div style={{ fontWeight:800, fontSize:15, color:"#2A5C1B", marginTop:6 }}>{currency(o.price*o.qty)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CUSTOMERS */}
        {tab==="customers" && (
          <div style={{ animation:"fadeIn .3s" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
              <div style={{ fontWeight:800, fontSize:15 }}>Customer Directory</div>
              <Btn small onClick={()=>setShowCustForm(true)}>+ Add</Btn>
            </div>
            {customers.length===0 && <div style={{ textAlign:"center", color:"#9EAD9B", padding:"40px 0" }}>No customers yet.</div>}
            {customers.map(c=>{
              const cOrders = orders.filter(o=>o.phone===c.phone||o.customerId===c.id);
              const cRevenue = cOrders.filter(o=>o.status==="Delivered").reduce((s,o)=>s+o.price*o.qty,0);
              return (
                <div key={c.id} style={{ background:"#fff", borderRadius:14, padding:"15px 16px", marginBottom:10, boxShadow:"0 2px 10px rgba(42,92,27,.06)" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                    <div>
                      <div style={{ fontWeight:800, fontSize:14 }}>{c.name}</div>
                      <div style={{ fontSize:12, color:"#6B7B6E", marginTop:3 }}>📞 {c.phone}</div>
                      <div style={{ fontSize:12, color:"#6B7B6E", marginTop:2 }}>📍 {c.location||"—"}</div>
                      {c.notes && <div style={{ fontSize:11, color:"#9EAD9B", marginTop:3, fontStyle:"italic" }}>"{c.notes}"</div>}
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ background:"#EAF0E7", borderRadius:8, padding:"4px 10px", fontSize:11, fontWeight:700, color:"#2A5C1B" }}>{cOrders.length} orders</div>
                      {cRevenue>0 && <div style={{ fontSize:12, color:"#4A6B3C", fontWeight:700, marginTop:6 }}>{currency(cRevenue)}</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* INVENTORY */}
        {tab==="inventory" && (
          <div style={{ animation:"fadeIn .3s" }}>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:20 }}>
              <StatCard icon="🟢" label="Available" value={inventory.available} sub="Ready to sell" accent="#4CAF50" />
              <StatCard icon="🟡" label="Reserved" value={inventory.reserved} sub="Active orders" accent="#FFC107" />
              <StatCard icon="⚫" label="Sold" value={inventory.sold} sub="Fulfilled" accent="#90A4AE" />
              <StatCard icon="🐷" label="On Farm" value={inventory.available+inventory.reserved} sub="Current stock" accent="#2A5C1B" />
            </div>

            <div style={{ background:"#fff", borderRadius:16, padding:18, marginBottom:16, boxShadow:"0 2px 12px rgba(42,92,27,.07)" }}>
              <div style={{ fontWeight:800, fontSize:14, marginBottom:14 }}>Stock Breakdown</div>
              {[
                {label:"Available",val:inventory.available,color:"#4CAF50"},
                {label:"Reserved",val:inventory.reserved,color:"#FFC107"},
                {label:"Sold",val:inventory.sold,color:"#90A4AE"},
              ].map(s=>{
                const total = inventory.available+inventory.reserved+inventory.sold;
                const p = pctOf(s.val,total);
                return (
                  <div key={s.label} style={{ marginBottom:14 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, fontWeight:700, marginBottom:5, color:"#4A6B3C" }}>
                      <span>{s.label}</span><span>{s.val} pigs ({p}%)</span>
                    </div>
                    <div style={{ height:12, background:"#EAF0E7", borderRadius:10, overflow:"hidden" }}>
                      <div style={{ height:"100%", width:`${p}%`, background:s.color, borderRadius:10, transition:"width .6s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ background:"#fff", borderRadius:16, padding:18, boxShadow:"0 2px 12px rgba(42,92,27,.07)" }}>
              <div style={{ fontWeight:800, fontSize:14, marginBottom:12 }}>➕ Add Pigs to Stock</div>
              <div style={{ display:"flex", gap:10 }}>
                <input type="number" min={1} placeholder="Number of pigs" value={addStock}
                  onChange={e=>setAddStock(e.target.value)}
                  style={{ flex:1, padding:"10px 14px", border:"1.5px solid #D8E4D4", borderRadius:10, fontSize:14, outline:"none", fontFamily:"inherit", background:"#FAFCFA" }} />
                <Btn onClick={handleAddStock}>Add</Btn>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div style={{ position:"fixed", bottom:0, left:0, right:0, background:"#fff",
        borderTop:"1px solid #EAF0E7", display:"flex", justifyContent:"space-around",
        padding:"8px 0 env(safe-area-inset-bottom)", boxShadow:"0 -4px 20px rgba(42,92,27,.08)", zIndex:100 }}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:3,
              background:"none", border:"none", cursor:"pointer", padding:"4px 16px",
              color: tab===t.id?"#2A5C1B":"#9EAD9B", transition:"color .2s" }}>
            <span style={{ fontSize:20 }}>{t.icon}</span>
            <span style={{ fontSize:10, fontWeight:700, letterSpacing:.3 }}>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Modals */}
      {showOrderForm && <OrderForm customers={customers} inventory={inventory} onSave={handleCreateOrder} onClose={()=>setShowOrderForm(false)} />}
      {selectedOrder && <OrderDetail order={selectedOrder} onAdvance={handleAdvance} onCancel={handleCancel} onClose={()=>setSelectedOrder(null)} />}
      {showCustForm && (
        <Modal title="👤 New Customer" onClose={()=>setShowCustForm(false)}>
          <Input label="Full Name *" placeholder="e.g. Kwame Asante" value={custForm.name} onChange={e=>setCustForm(p=>({...p,name:e.target.value}))} />
          <Input label="Phone *" placeholder="e.g. 0244123456" value={custForm.phone} onChange={e=>setCustForm(p=>({...p,phone:e.target.value}))} />
          <Input label="Location" placeholder="e.g. Accra, Greater Accra" value={custForm.location} onChange={e=>setCustForm(p=>({...p,location:e.target.value}))} />
          <Input label="Notes" placeholder="Any notes about this customer" value={custForm.notes} onChange={e=>setCustForm(p=>({...p,notes:e.target.value}))} />
          <div style={{ display:"flex", gap:10, marginTop:4 }}>
            <Btn onClick={handleAddCustomer} style={{ flex:1 }}>✓ Save Customer</Btn>
            <Btn variant="ghost" onClick={()=>setShowCustForm(false)}>Cancel</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
// 