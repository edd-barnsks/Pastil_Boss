import React, {useCallback,useEffect,useRef,useState} from 'react';
import {Truck, MapPin, Phone, Navigation, RefreshCw, PackageCheck, Clock, CheckCircle2, AlertTriangle, LogOut, Settings} from 'lucide-react';
import {deliveryApi} from '../../services/api';
import SafeImage,{defaultLogo} from '../SafeImage';
const labels={pending:'Awaiting preparation',preparing:'Awaiting pickup',out_for_delivery:'On the road',delivered:'Delivered',cancelled:'Cancelled'};
const money=n=>`₱${Number(n||0).toFixed(2)}`;
const when=s=>s?new Date(s).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'}):'—';
function Ticket({order,disabled,onAction}){
 const [issue,setIssue]=useState(''),[report,setReport]=useState(false),[cash,setCash]=useState(false);
 const cod=order.payment_method==='cod'&&order.payment_status==='pending';
 const onRoad=order.order_status==='out_for_delivery';
 const canPickup=order.order_status==='preparing';
 const phone=(order.customer_phone||'').replace(/[^0-9+]/g,'');
 const maps='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(order.delivery_address||'');
 return <article className="rounded-3xl border border-orange-100 bg-white shadow-sm overflow-hidden">
   <div className="p-4 sm:p-5 bg-orange-50 flex flex-wrap gap-2 items-center justify-between"><div><p className="text-xs uppercase tracking-widest font-bold text-orange-700">Delivery ticket</p><h2 className="font-black text-lg">{order.order_number}</h2></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${onRoad?'bg-blue-100 text-blue-800':'bg-orange-100 text-orange-800'}`}>{labels[order.order_status]}</span></div>
   <div className="p-4 sm:p-5 space-y-4">
    <div><p className="text-xs text-stone-500">Deliver to</p><h3 className="font-bold text-lg break-words">{order.customer_name}</h3><p className="flex gap-2 text-sm mt-1"><MapPin className="w-4 h-4 shrink-0 text-orange-600"/><span className="break-words min-w-0">{order.delivery_address}</span></p>{order.delivery_landmark&&<p className="text-sm text-stone-600 mt-1">Landmark: {order.delivery_landmark}</p>}{order.delivery_instructions&&<p className="text-sm bg-amber-50 p-3 rounded-xl mt-2 whitespace-pre-wrap break-words">Instructions: {order.delivery_instructions}</p>}</div>
    <div className="grid grid-cols-2 gap-2">{phone&&<a href={'tel:'+phone} className="ui-secondary flex justify-center items-center gap-2 min-h-12"><Phone className="w-4 h-4"/> Call</a>}{order.delivery_address&&<a href={maps} target="_blank" rel="noopener noreferrer" className="ui-secondary flex justify-center items-center gap-2 min-h-12"><Navigation className="w-4 h-4"/> Directions</a>}</div>
    <details className="border border-stone-200 rounded-xl p-3"><summary className="font-bold text-sm cursor-pointer">Order contents ({order.items.length} products)</summary><div className="space-y-1 mt-2">{order.items.map((item,i)=><p key={i} className="text-sm">{item.quantity} × {item.name}</p>)}</div></details>
    <div className="grid grid-cols-2 gap-2"><div className="bg-stone-50 rounded-xl p-3"><p className="text-xs text-stone-500">Order total</p><p className="font-black text-xl">{money(order.total_amount)}</p></div><div className={`rounded-xl p-3 ${cod?'bg-amber-50':'bg-stone-50'}`}><p className="text-xs text-stone-500">Payment • {order.payment_method.toUpperCase()}</p><p className="font-bold text-sm">{cod?`Collect ${money(order.total_amount)}`:order.payment_status==='paid'?'Already paid':order.payment_status==='refunded'?'Refunded':'Store to verify'}</p></div></div>
    {order.estimated_delivery_at&&<p className="text-xs text-stone-500 flex items-center gap-1"><Clock className="w-4 h-4"/> Estimated: {when(order.estimated_delivery_at)}</p>}
    {order.delivery_issue&&<div role="status" className="bg-red-50 text-red-800 rounded-xl p-3 text-sm break-words"><strong>Reported issue</strong><p>{order.delivery_issue}</p><p className="text-xs mt-1">{when(order.delivery_issue_at)}</p></div>}
    {order.order_status==='pending'&&<p className="text-sm text-stone-600 bg-stone-50 p-3 rounded-xl">Wait until the store starts preparing this order.</p>}
    {canPickup&&<button disabled={disabled} className="ui-button w-full min-h-12 flex items-center justify-center gap-2" onClick={()=>{if(window.confirm('Confirm you have physically received the complete order from the store?'))onAction(order,'pickup')}}><PackageCheck className="w-5 h-5"/> Confirm pickup</button>}
    {onRoad&&<>{cod&&<label className="flex gap-3 items-start text-sm font-medium p-3 bg-amber-50 rounded-xl"><input type="checkbox" className="mt-1" checked={cash} disabled={disabled} onChange={e=>setCash(e.target.checked)}/> I received the full {money(order.total_amount)} in cash from the customer.</label>}<button disabled={disabled||(cod&&!cash)||order.payment_status==='refunded'} className="ui-button w-full min-h-12 flex items-center justify-center gap-2" onClick={()=>{if(window.confirm('Confirm the order was handed to the customer?'))onAction(order,'deliver',{cash_collected:cod&&cash})}}><CheckCircle2 className="w-5 h-5"/> Mark delivered</button></>}
    {(canPickup||onRoad)&&<><button disabled={disabled} className="ui-secondary w-full flex justify-center gap-2 items-center min-h-12" onClick={()=>setReport(v=>!v)}><AlertTriangle className="w-4 h-4"/> Report a delivery issue</button>{report&&<form className="space-y-2" onSubmit={async e=>{e.preventDefault();if(await onAction(order,'issue',{issue:issue.trim()})){setIssue('');setReport(false)}}}><label className="text-sm font-bold" htmlFor={'issue-'+order.id}>What happened?</label><textarea id={'issue-'+order.id} className="ui-input w-full" placeholder="Customer unreachable, wrong address, vehicle problem…" required maxLength={500} value={issue} onChange={e=>setIssue(e.target.value)}/><button className="ui-button w-full" disabled={disabled||!issue.trim()}>Send issue to store</button><p className="text-xs text-stone-500">Reporting an issue does not cancel the order or change stock.</p></form>}</>}
   </div>
 </article>
}
export default function DriverPortal({user,storeSettings,onSettings,onLogout}){
 const [data,setData]=useState({active:[],history:[]}),[tab,setTab]=useState('active'),[filter,setFilter]=useState('all'),[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[last,setLast]=useState(null);
 const live=useRef(false),request=useRef(0),mutating=useRef(false),fetching=useRef(false);
 const refresh=useCallback(async(force=false)=>{
  if(!force&&(document.hidden||mutating.current||fetching.current))return;
  const seq=++request.current;fetching.current=true;
  try{const result=await deliveryApi.list();if(live.current&&seq===request.current){setData(result);setError('');setLast(new Date());}}
  catch(e){if(live.current&&seq===request.current){setData({active:[],history:[]});setError(e.message);}}
  finally{if(seq===request.current){fetching.current=false;if(live.current)setLoading(false)}}
 },[]);
 useEffect(()=>{live.current=true;refresh(true);const t=setInterval(()=>refresh(),10000);return()=>{live.current=false;request.current++;fetching.current=false;clearInterval(t)}},[refresh]);
 const act=async(o,action,extra={})=>{
  if(mutating.current)return false;mutating.current=true;setBusy(true);setNotice('');
  // Invalidate any older in-flight poll before the mutation.
  request.current++;fetching.current=false;
  try{await deliveryApi.update(o.id,{action,expected_status:o.order_status,...extra});await refresh(true);if(live.current)setNotice(action==='issue'?'Issue reported to store.':action==='pickup'?'Pickup confirmed. Customer tracking updated.':'Delivery completed.');return true;}
  catch(e){await refresh(true);if(live.current)setNotice(e.message);return false;}
  finally{mutating.current=false;if(live.current)setBusy(false)}
 };
 const active=data.active||[],history=data.history||[];
 const filtered=active.filter(o=>filter==='all'||o.order_status===filter);
 return <div className="min-h-screen bg-[#fff7ed] text-stone-900">
  <header className="bg-white border-b border-orange-100 sticky top-0 z-20"><div className="max-w-6xl mx-auto p-3 sm:p-4 flex items-center gap-3"><SafeImage src={storeSettings.logo_url||defaultLogo} alt="Store logo" className="w-11 h-11 object-contain rounded-xl"/><div className="flex-1 min-w-0"><p className="font-black truncate">{storeSettings.name}</p><p className="text-xs font-bold text-orange-700">Delivery workspace</p></div><button className="ui-secondary !p-3" aria-label="Account settings" onClick={onSettings}><Settings className="w-5 h-5"/></button><button className="ui-secondary !p-3" aria-label="Sign out" onClick={onLogout}><LogOut className="w-5 h-5"/></button></div></header>
  <main className="max-w-6xl mx-auto p-4 sm:p-7 space-y-5"><section className="rounded-3xl bg-stone-900 text-white p-5 sm:p-7 flex justify-between items-center gap-3"><div><p className="text-xs font-bold text-orange-300 uppercase tracking-widest">Driver portal</p><h1 className="text-2xl sm:text-3xl font-black mt-1 break-words">Hello, {user.name}</h1><p className="text-sm text-stone-300 mt-1">Manage your assigned deliveries in one place.</p></div><Truck className="hidden sm:block w-16 h-16 text-orange-400 shrink-0"/></section>
  <div className="grid grid-cols-3 gap-2 sm:gap-4">{[['Assigned',active.length],['On the road',active.filter(o=>o.order_status==='out_for_delivery').length],['Delivered (recent)',history.filter(o=>o.order_status==='delivered').length]].map(([label,n])=><div key={label} className="bg-white rounded-2xl border border-orange-100 p-3 sm:p-4"><p className="text-xs text-stone-600">{label}</p><p className="text-2xl font-black text-orange-700">{n}</p></div>)}</div>
  <div className="flex flex-wrap items-center gap-2"><button className={tab==='active'?'ui-button':'ui-secondary'} onClick={()=>setTab('active')}>Active deliveries</button><button className={tab==='history'?'ui-button':'ui-secondary'} onClick={()=>setTab('history')}>History</button><button className="ui-secondary ml-auto flex gap-2 items-center" disabled={busy||loading} onClick={()=>refresh(true)}><RefreshCw className="w-4 h-4"/> Refresh</button></div>
  <p className="text-xs text-stone-500">{last?`Last synced ${last.toLocaleTimeString()}`:'Waiting for server'} · Updates every 10 seconds while open</p>
  {error&&<div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-800">{error} <button className="underline font-bold" onClick={()=>refresh(true)}>Retry</button></div>}
  {notice&&<div role="status" className="bg-white border rounded-xl p-3 text-sm" onClick={()=>setNotice('')}>{notice}</div>}
  {loading?<p role="status" className="text-center text-stone-500 py-8">Loading assigned deliveries…</p>:!error&&(tab==='active'?<><label className="flex items-center gap-2 text-sm font-bold">Status <select className="ui-input flex-1 sm:flex-none" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All active</option>{Object.entries(labels).slice(0,3).map(([s,l])=><option key={s} value={s}>{l}</option>)}</select></label>{filtered.length?<div className="grid md:grid-cols-2 gap-4 items-start">{filtered.map(o=><Ticket key={`${o.id}-${o.order_status}-${o.payment_status}`} order={o} disabled={busy} onAction={act}/>)}</div>:<div className="ui-panel py-10 text-center"><Truck className="mx-auto w-10 h-10 text-orange-400 mb-3"/><h2 className="font-black">No matching deliveries</h2><p className="text-sm text-stone-500">New assignments will appear automatically.</p></div>}</>:<section className="ui-panel space-y-3"><h2 className="font-black text-lg">Recent completed and cancelled deliveries</h2><p className="text-xs text-stone-500">Up to 50 recent records. Customer contact information is hidden after completion.</p>{history.length?history.map(o=><div key={o.id} className="border-b border-stone-100 py-3 flex flex-wrap gap-2 justify-between"><div><strong>{o.order_number}</strong><p className="text-xs text-stone-500">{when(o.status_history?.filter(h=>h.status===o.order_status).at(-1)?.at)}</p></div><div className="text-right"><p className="font-bold">{money(o.total_amount)}</p><p className="text-xs">{labels[o.order_status]} · {o.payment_status}</p></div></div>):<p className="text-sm text-stone-500">No previous deliveries.</p>}</section>)}
  </main>
 </div>
}
