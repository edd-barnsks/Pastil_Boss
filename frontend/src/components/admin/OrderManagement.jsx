import React, { useState, useEffect } from 'react';
import { Eye, Clock, CheckCircle2, Truck, XCircle, Search, RefreshCw, MapPin, Phone } from 'lucide-react';
import { ordersApi, deliveryApi } from '../../services/api';

export default function OrderManagement({ showToast, onRefreshAll }) {
    const [layout,setLayout]=useState('board'),[updating,setUpdating]=useState(null),[now,setNow]=useState(Date.now());
    const stages=[['pending','Pending'],['preparing','Preparing'],['out_for_delivery','Out for delivery'],['delivered','Delivered'],['cancelled','Cancelled']];
    useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(t)},[]);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('all');
    const [channel,setChannel]=useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [drivers,setDrivers]=useState([]),[driverError,setDriverError]=useState(''),[driverChoice,setDriverChoice]=useState('');
    const fetchDrivers=async()=>{try{setDrivers(await deliveryApi.drivers());setDriverError('')}catch(e){setDriverError(e.message)}};
    useEffect(()=>{fetchDrivers()},[]);
    useEffect(()=>{setDriverChoice(selectedOrder?.driver_id==null?'':String(selectedOrder.driver_id))},[selectedOrder?.id,selectedOrder?.driver_id]);
    const assignDriver=async()=>{
      if(!selectedOrder||updating!==null)return;
      setUpdating(selectedOrder.id);
      try{const result=await deliveryApi.assign(selectedOrder.id,{driver_id:driverChoice?Number(driverChoice):null,expected_driver_id:selectedOrder.driver_id??null,expected_status:selectedOrder.order_status});setSelectedOrder(old=>old?.id===result.order.id?{...old,...result.order}:old);showToast?.('Delivery assignment updated','success');await fetchOrders();}
      catch(e){showToast?.(e.message,'error');await fetchOrders();}
      finally{setUpdating(null)}
    };

    const fetchOrders = async () => {
        setLoading(true);
        try {
            const params = {};
            if (statusFilter !== 'all') params.status = statusFilter;
            if (searchQuery) params.search = searchQuery;
            if(channel!=='all')params.channel=channel;
            const res = await ordersApi.getAll(params);
            setOrders(res || []);
            setSelectedOrder(old=>old?(res||[]).find(o=>o.id===old.id)||null:old);
        } catch (err) {
            showToast?.('Failed to load orders', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders();
    }, [statusFilter,channel,searchQuery]);

    const handleUpdateStatus = async (orderId, newStatus, paymentStatus=null) => {
        if(updating!==null)return;
        const old=orders.find(o=>o.id===orderId);
        if(newStatus===old?.order_status&&!paymentStatus)return;
        if(newStatus==='cancelled'&&!window.confirm('Cancel this order and restore its stock?'))return;
        setUpdating(orderId);
        try {
            const result=await ordersApi.updateStatus(orderId, { order_status: newStatus, expected_status:old?.order_status,...(paymentStatus?{payment_status:paymentStatus}:{}) });
            showToast?.(`Order updated to ${newStatus.toUpperCase()}`, 'success');
            setSelectedOrder(prev=>prev?.id===orderId?{...prev,...result.order}:prev);
            fetchOrders();
            onRefreshAll?.();
        } catch (err) {
            showToast?.(err.message || 'Failed to update order status', 'error');
            fetchOrders();
        } finally {setUpdating(null)}
    };

    return (
        <div className="space-y-6">
            {/* Header and Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs">
                <div>
                    <h2 className="text-xl font-black text-stone-900">Orders Management</h2>
                    <p className="text-xs text-stone-500">
                        Track customer orders, manage preparation stages, and dispatch riders across Davao City.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <input className="ui-input sm:w-40" placeholder="Search orders" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)}/><select className="ui-input sm:w-auto" value={channel} onChange={e=>setChannel(e.target.value)}><option value="all">All channels</option><option value="online">Online</option><option value="walk_in">Walk-in</option></select>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 focus:ring-2 focus:ring-amber-500"
                    >
                        <option value="all">All Orders</option>
                        <option value="pending">Pending</option>
                        <option value="preparing">Cooking / Preparing</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                    </select>

                    <button
                        onClick={()=>{fetchOrders();fetchDrivers()}}
                        className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700"
                        title="Refresh Orders"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{[['pending','Pending'],['preparing','Preparing'],['out_for_delivery','Dispatch'],['delivered','Delivered'],['cancelled','Cancelled']].map(([status,label])=><button key={status} onClick={()=>setStatusFilter(statusFilter===status?'all':status)} className={`ui-panel text-left text-xs font-bold ${statusFilter===status?'ring-2 ring-orange-500':''}`}><span className="block text-stone-500">{label}</span><span className="text-lg text-orange-700">{statusFilter==='all'||statusFilter===status?orders.filter(o=>o.order_status===status).length:'—'}</span></button>)}</div>
            <div className="flex gap-2"><button className={layout==='board'?'ui-button':'ui-secondary'} onClick={()=>setLayout('board')}>Order board</button><button className={layout==='table'?'ui-button':'ui-secondary'} onClick={()=>setLayout('table')}>Table view</button></div>
            {layout==='board'&&<div className="overflow-x-auto pb-3"><div className="grid grid-cols-5 gap-3 min-w-[1080px]">{stages.map(([status,label],index)=><section key={status} className="rounded-2xl bg-stone-100 border border-stone-200 p-3 space-y-3"><div className="flex items-center justify-between border-t-4 border-orange-500 pt-2"><h3 className="font-black text-sm">{label}</h3><span className="bg-white rounded-full px-2 text-xs font-bold">{orders.filter(o=>o.order_status===status).length}</span></div>{loading?<p className="text-xs text-stone-500">Loading…</p>:orders.filter(o=>o.order_status===status).map(o=>{const started=(o.status_history||[]).filter(h=>h.status===status).at(-1)?.at;const elapsed=started?Math.max(0,Math.floor((now-new Date(started).getTime())/60000)):null;return <article key={o.id} className="bg-white rounded-xl border border-stone-200 p-3 space-y-2"><div className="flex justify-between gap-1"><strong className="text-xs">{o.order_number}</strong><span className="text-xs text-stone-500">{o.channel==='walk_in'?'POS':'Online'}</span></div><p className="font-bold text-sm break-words">{o.customer_name}</p><p className="text-xs text-stone-500">{['pending','preparing','out_for_delivery'].includes(status)&&elapsed!==null?`${elapsed} min in stage`:new Date(o.created_at).toLocaleDateString()}</p><div className="text-xs space-y-1">{(o.items||[]).map(i=><p key={i.id}>{i.quantity} × {i.product?.name||'Product '+i.product_id}</p>)}</div><div className="flex justify-between text-xs"><strong>₱{Number(o.total_amount).toFixed(2)}</strong><span className="capitalize">{o.payment_status}</span></div>{o.channel==='online'&&<p className="text-xs text-stone-600">Driver: {o.driver_id?(drivers.find(d=>d.id===o.driver_id)?.name||`#${o.driver_id} (unavailable)`):'Unassigned'}</p>}{o.delivery_issue&&<p className="text-xs font-bold text-red-700 break-words">Delivery issue: {o.delivery_issue}</p>}<button className="ui-secondary w-full" onClick={()=>{setSelectedOrder(o);fetchDrivers()}}>View details / driver</button>{index<3&&<><button disabled={updating!==null} className="ui-button w-full text-xs" onClick={()=>handleUpdateStatus(o.id,stages[index+1][0])}>Move to {stages[index+1][1]}</button><button disabled={updating!==null} className="text-xs text-red-700 underline" onClick={()=>handleUpdateStatus(o.id,'cancelled')}>Cancel order</button></>}</article>})}{!loading&&!orders.some(o=>o.order_status===status)&&<p className="text-xs text-stone-500">No orders</p>}</section>)}</div></div>}
            {/* Orders Table */}
            {layout==='table'&&<div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-stone-600">
                        <thead className="bg-stone-50 text-stone-700 font-extrabold uppercase text-[10px] tracking-wider border-b border-stone-200">
                            <tr>
                                <th className="py-3.5 px-4">Order #</th>
                                <th className="py-3.5 px-4">Customer</th>
                                <th className="py-3.5 px-4">Date & Time</th>
                                <th className="py-3.5 px-4">Total Amount</th>
                                <th className="py-3.5 px-4">Payment</th>
                                <th className="py-3.5 px-4">Stage</th>
                                <th className="py-3.5 px-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {loading ? (
                                <tr>
                                    <td colSpan="7" className="py-12 text-center text-stone-400">Loading orders...</td>
                                </tr>
                            ) : orders.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="py-12 text-center text-stone-400">No orders found.</td>
                                </tr>
                            ) : (
                                orders.map((ord) => {
                                    const isDelivered = ord.order_status === 'delivered';
                                    const isCancelled = ord.order_status === 'cancelled';

                                    return (
                                        <tr key={ord.id} className="hover:bg-stone-50/80 transition-colors">
                                            <td className="py-3 px-4 font-mono font-bold text-stone-900">
                                                {ord.order_number} <span className="block text-[10px] text-stone-500">{ord.channel==='walk_in'?'Walk-in':'Online'}</span>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="font-bold text-stone-900">{ord.customer_name}</div>
                                                <div className="text-[10px] text-stone-400">{ord.customer_phone}</div>{ord.channel==='online'&&<div className="text-xs text-stone-600">Driver: {ord.driver_id?(drivers.find(d=>d.id===ord.driver_id)?.name||`#${ord.driver_id} (unavailable)`):'Unassigned'}</div>}{ord.delivery_issue&&<div className="text-xs text-red-700 font-bold break-words">Delivery issue reported</div>}
                                            </td>
                                            <td className="py-3 px-4 text-[11px] text-stone-500">
                                                {new Date(ord.created_at).toLocaleDateString()} {new Date(ord.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </td>
                                            <td className="py-3 px-4 font-black text-stone-900">
                                                ₱{Number(ord.total_amount).toFixed(2)}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="font-bold text-stone-800 uppercase text-[11px]">
                                                    {ord.payment_method}
                                                </div>
                                                <span className={`inline-block text-[9px] font-extrabold uppercase px-1.5 rounded-sm ${
                                                    ord.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                    {ord.payment_status}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4">
                                                <select
                                                    value={ord.order_status}
                                                    disabled={isCancelled||isDelivered||updating!==null}
                                                    onChange={(e) => handleUpdateStatus(ord.id, e.target.value)}
                                                    className="px-2 py-1 bg-stone-50 border border-stone-200 rounded-lg text-xs font-bold text-stone-800 focus:ring-2 focus:ring-amber-500"
                                                >
                                                    <option value="pending">Pending</option>
                                                    <option value="preparing">Cooking / Packing</option>
                                                    <option value="out_for_delivery">Out for Delivery</option>
                                                    <option value="delivered">Delivered</option>
                                                    <option value="cancelled">Cancelled</option>
                                                </select>
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <button
                                                    onClick={() => {setSelectedOrder(ord);fetchDrivers()}}
                                                    className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
                                                    title="View Full Order Details"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            }
            {/* Order Details Modal */}
            {selectedOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
                    <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-6 shadow-2xl border border-stone-200 space-y-4">
                        <div className="flex justify-between items-center pb-3 border-b border-stone-200">
                            <div>
                                <span className="text-xs uppercase font-bold tracking-wider text-amber-600">
                                    Order Breakdown
                                </span>
                                <h3 className="text-lg font-black text-stone-900">
                                    #{selectedOrder.order_number}
                                </h3>
                            </div>
                            <button
                                onClick={() => setSelectedOrder(null)}
                                className="text-stone-400 hover:text-stone-700"
                            >
                                <XCircle className="w-5 h-5" />
                            </button>
                        </div>

                        {selectedOrder.order_status==='cancelled'?<p className="bg-red-50 text-red-700 p-2 rounded-xl text-sm font-bold">Cancelled</p>:<div className="grid grid-cols-4 gap-1">{['pending','preparing','out_for_delivery','delivered'].map((status,i,a)=><div key={status} className="text-xs capitalize text-center"><div className={`h-2 rounded-full mb-1 ${i<=a.indexOf(selectedOrder.order_status)?'bg-orange-500':'bg-stone-200'}`}/>{status.replaceAll('_',' ')}</div>)}</div>}
                        {selectedOrder.channel==='online'&&<section className="bg-orange-50 rounded-2xl p-3 space-y-2 border border-orange-200"><h4 className="font-black text-sm flex items-center gap-2"><Truck className="w-4 h-4"/> Delivery assignment</h4><p className="text-xs">Current: {selectedOrder.driver_id?(drivers.find(d=>d.id===selectedOrder.driver_id)?.name||`Driver #${selectedOrder.driver_id} (not active or unavailable)`):'Unassigned'}</p>{selectedOrder.delivery_issue&&<p className="text-sm text-red-700 break-words">Reported issue: {selectedOrder.delivery_issue}</p>}{['pending','preparing','out_for_delivery'].includes(selectedOrder.order_status)&&<><label className="text-xs font-bold" htmlFor="driver-assignment">Assign or reassign driver</label><select id="driver-assignment" className="ui-input w-full" value={driverChoice} onChange={e=>setDriverChoice(e.target.value)} disabled={updating!==null||!!driverError}><option value="">Unassigned</option>{selectedOrder.driver_id&&!drivers.some(d=>d.id===selectedOrder.driver_id)&&<option disabled value={String(selectedOrder.driver_id)}>Current driver unavailable</option>}{drivers.map(d=><option key={d.id} value={String(d.id)}>{d.name}</option>)}</select>{driverError&&<p className="text-xs text-red-700">{driverError} <button onClick={fetchDrivers} className="underline">Retry</button></p>}<button className="ui-button w-full" disabled={updating!==null||!!driverError||driverChoice===String(selectedOrder.driver_id??'')} onClick={assignDriver}>Save driver assignment</button><p className="text-xs text-stone-600">Only active drivers are available. Confirm the physical handover before pickup. Reassign if a driver becomes unavailable.</p></>}</section>}
                        {/* Customer & Address Details */}
                        <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-100 text-xs space-y-1.5">
                            <div className="flex justify-between">
                                <span className="text-stone-500">Customer:</span>
                                <span className="font-bold text-stone-900">{selectedOrder.customer_name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-stone-500">Mobile Phone:</span>
                                <span className="font-bold text-stone-900">{selectedOrder.customer_phone}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-stone-500">Address:</span>
                                <span className="font-semibold text-stone-900 text-right">{selectedOrder.delivery_address}</span>
                            </div>
                            {selectedOrder.delivery_landmark && (
                                <div className="flex justify-between">
                                    <span className="text-stone-500">Landmark:</span>
                                    <span className="text-stone-700">{selectedOrder.delivery_landmark}</span>
                                </div>
                            )}
                        </div>

                        {selectedOrder.delivery_instructions&&<div className="ui-panel text-sm"><strong>Order notes</strong><p className="whitespace-pre-wrap break-words">{selectedOrder.delivery_instructions}</p></div>}
                        {/* Items */}
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                            {selectedOrder.items?.map((item) => (
                                <div key={item.id} className="flex justify-between text-xs py-1 border-b border-stone-100">
                                    <div>
                                        <span className="font-black text-amber-600 mr-2">{item.quantity}x</span>
                                        <span className="font-bold text-stone-900">{item.product?.name}</span>
                                    </div>
                                    <span className="font-bold text-stone-900">₱{Number(item.subtotal).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>

                        {/* Financials */}
                        <div className="p-3 bg-amber-50/60 rounded-2xl border border-amber-200/80 text-xs space-y-1">
                            <div className="flex justify-between">
                                <span>Subtotal</span>
                                <span>₱{Number(selectedOrder.subtotal).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-700 font-semibold">
                                <span>Discount</span>
                                <span>-₱{Number(selectedOrder.discount_amount).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between"><span>Delivery fee</span><span>₱{Number(selectedOrder.service_fee||0).toFixed(2)}</span></div>
                            <div className="flex justify-between font-black text-sm text-stone-900 pt-1 border-t border-amber-200">
                                <span>Total Amount</span>
                                <span className="text-amber-600">₱{Number(selectedOrder.total_amount).toFixed(2)}</span>
                            </div>
                        </div>

                        {selectedOrder.payment_status==='pending'&&selectedOrder.order_status!=='cancelled'&&<button disabled={updating!==null} className="ui-secondary w-full" onClick={()=>{if(window.confirm('Confirm payment was actually received? This does not charge the customer.'))handleUpdateStatus(selectedOrder.id,selectedOrder.order_status,'paid')}}>Confirm payment received</button>}
                        <button
                            onClick={() => setSelectedOrder(null)}
                            className="w-full py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors"
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
