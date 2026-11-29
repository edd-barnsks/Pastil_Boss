import React, {useEffect,useState} from 'react';
import {ordersApi,customerApi} from '../../services/api';
export const money = n => `₱${Number(n || 0).toFixed(2)}`;
export function printReceipt(order, storeName = 'Pastil Rice Davao') {
    const w = window.open('', '_blank', 'width=500,height=680');
    if (!w) return false;
    const doc = w.document;
    doc.title = 'Receipt ' + order.order_number;
    const add = (tag, value) => { const el = doc.createElement(tag); el.textContent = value; doc.body.appendChild(el); };
    const style = doc.createElement('style'); style.textContent = 'body{font:14px system-ui;max-width:420px;margin:30px auto;padding:20px;color:#292524}h1{font-size:24px;text-align:center;color:#ea580c}h2{font-size:18px;border-bottom:1px solid #ddd;padding-bottom:8px}p{margin:8px 0}hr{border:0;border-top:1px dashed #aaa}@media print{body{margin:0 auto;padding:8px}h1{color:#000}}'; doc.head.appendChild(style);
    add('h1',storeName); add('h2','Order receipt'); add('p',order.order_number); add('p','Customer: '+(order.customer_name||'Guest')); if(order.delivery_address)add('p','Address: '+order.delivery_address); add('p',new Date(order.created_at).toLocaleString());
    (order.items || []).forEach(i => add('p',`${i.quantity} × ${i.product?.name || 'Product '+i.product_id} — ${money(i.subtotal)}`));
    add('hr',''); add('p','Subtotal: '+money(order.subtotal)); add('p','Discount: '+money(order.discount_amount)); add('p','Service fee: '+money(order.service_fee)); add('h2','Total: '+money(order.total_amount)); add('p',`Payment: ${order.payment_method} (${order.payment_status})`); add('p',`Status: ${order.order_status}`); add('p','Order summary — not an official tax invoice.');
    w.focus(); w.print(); return true;
}
export default function OrderHistory({user,guestOrders,onTrack,onReorder,onSignIn,storeName,onCancelled}) {
    const [orders,setOrders]=useState([]), [loading,setLoading]=useState(true), [error,setError]=useState(''), [filter,setFilter]=useState('all');
    const customer=user?.role==='customer';
    const refresh=async()=>{setLoading(true);setError('');try { const data=customer?await ordersApi.getAll():await Promise.all(guestOrders.map(async g=>({...await ordersApi.guestTrack(g.id,g.token),guest_token:g.token})));setOrders(data || []);}catch(e){setError(e.message);}finally{setLoading(false);}};
    useEffect(()=>{setOrders([]);refresh();},[user?.id,customer,guestOrders]);
    const visible=orders.filter(o=>filter==='all'||(filter==='active'?!['delivered','cancelled'].includes(o.order_status):o.order_status===filter));
    const [cancelling,setCancelling]=useState(null);
    const cancel=async o=>{if(!confirm('Cancel this order? Reserved stock will be returned.'))return;setCancelling(o.id);try{await customerApi.cancelOrder(o.id);await refresh();onCancelled?.()}catch(e){alert(e.message)}finally{setCancelling(null)}};
    return <section className="max-w-5xl mx-auto px-4 py-10 space-y-6"><div className="flex flex-wrap justify-between items-center gap-3"><div><p className="text-orange-700 font-bold text-xs uppercase">{customer ? 'Your account' : 'Guest checkout'}</p><h1 className="text-3xl font-black">{customer ? 'My orders' : 'Track guest orders'}</h1><p className="text-sm text-stone-600">Track, review, print or order your favorites again.</p></div><button className="ui-button" onClick={refresh}>Refresh orders</button></div>
    {!customer&&<div className="ui-panel text-sm">Guest orders are available on this browser only. <button className="text-orange-700 font-bold" onClick={onSignIn}>Sign in</button> for account order history.</div>}
    <div className="flex gap-2 flex-wrap">{['all','active','delivered','cancelled'].map(f=><button key={f} onClick={()=>setFilter(f)} className={filter===f?'ui-button':'ui-secondary'}>{f==='all'?'All orders':f==='active'?'In progress':f==='delivered'?'Completed':'Cancelled'}</button>)}</div>
    {loading?<p role="status">Loading orders…</p>:error?<p role="alert" className="text-red-700">{error} <button onClick={refresh} className="underline">Retry</button></p>:visible.length===0?<div className="ui-panel text-center py-14">No orders to show yet.</div>:visible.map(o=><article key={o.id} className="ui-panel space-y-4"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-black">{o.order_number}</h2><p className="text-xs text-stone-500">{new Date(o.created_at).toLocaleString()}</p></div><div className="text-right"><p className="font-bold text-orange-700">{money(o.total_amount)}</p><span className="text-xs font-bold capitalize">{o.order_status.replaceAll('_',' ')}</span></div></div><div className="border-t border-stone-100 pt-3 text-sm">{o.items?.map(i=><p key={i.id}>{i.quantity} × {i.product?.name||'Product '+i.product_id}</p>)}</div><div className="flex flex-wrap gap-2"><button className="ui-button" onClick={()=>onTrack(o)}>Track / Details</button><button className="ui-secondary" onClick={()=>onReorder(o)}>Order again</button>{customer&&o.channel==='online'&&o.order_status==='pending'&&o.payment_status==='pending'&&<button disabled={cancelling===o.id} className="ui-secondary text-red-700" onClick={()=>cancel(o)}>Cancel order</button>}<button className="ui-secondary" onClick={()=>printReceipt(o,storeName)||alert('Allow pop-ups to print the receipt.')}>Print receipt</button></div></article>)}
    </section>;
}
