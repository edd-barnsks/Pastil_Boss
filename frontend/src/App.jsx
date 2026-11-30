import React, { useState, useEffect, lazy } from 'react';
import OrderHistory from './components/customer/OrderHistory';
import {defaultLogo,imageSource} from './components/SafeImage';
import Navbar from './components/Navbar';
const DriverPortal = lazy(() => import('./components/driver/DriverPortal'));
import Storefront from './components/customer/Storefront';
import ProductDetailModal from './components/customer/ProductDetailModal';
import QuantityModal from './components/customer/QuantityModal';
import CartDrawer from './components/customer/CartDrawer';
import CheckoutModal from './components/customer/CheckoutModal';
import OrderTrackerModal from './components/customer/OrderTrackerModal';
const Dashboard = lazy(() => import('./components/admin/Dashboard'));
import AuthModal from './components/AuthModal';
import AccountSettingsModal from './components/AccountSettingsModal';
import { authApi, productsApi, categoriesApi, suppliersApi, reviewsApi, inventoryApi, ordersApi, settingsApi, customerApi } from './services/api';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export default function App() {
    const [activeView, setActiveView] = useState('storefront'); // Home, menu, or staff dashboard
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [storeSettings,setStoreSettings] = useState({name:'Pastil Rice Davao'});
    const [loadingData,setLoadingData] = useState(true);
    const [loadError,setLoadError] = useState('');
    const [sort,setSort] = useState('default');
    const [favoritesOnly,setFavoritesOnly] = useState(false);
    const [availableOnly,setAvailableOnly] = useState(false);
    const [guestOrders,setGuestOrders] = useState(()=>{try{return JSON.parse(localStorage.getItem('pastil_guest_orders')||'[]')}catch{return []}});
    const [trackerOpen,setTrackerOpen] = useState(false);
    const [trackingError,setTrackingError] = useState('');
    const [favoriteIds,setFavoriteIds] = useState([]);
    const [lowStockCount, setLowStockCount] = useState(0);

    // Filters for storefront
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Cart state
    const [cart, setCart] = useState(() => {
        try {
            const saved = localStorage.getItem('pastil_cart');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    // User authentication state
    const [user, setUser] = useState(() => {
        try {
            const saved = localStorage.getItem('pastil_user');
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    // Personal order history is not a staff workspace. Guests retain token-based tracking.
    const personalOrderView = user?.role === 'customer' ? 'orders' : !user ? 'guest-orders' : null;
    const isPersonalOrderView = activeView === 'orders' || activeView === 'guest-orders';
    const canShowOrderHistory = isPersonalOrderView && activeView === personalOrderView;
    useEffect(() => {
        if (isPersonalOrderView && !canShowOrderHistory) {
            setActiveView(['admin', 'staff'].includes(user?.role) ? 'admin' : 'storefront');
        }
    }, [isPersonalOrderView, canShowOrderHistory, user?.role]);

    const [addresses,setAddresses]=useState([]);
    const [preferencesReady,setPreferencesReady]=useState(false);
    const [favoriteSaving,setFavoriteSaving]=useState(false);
    const [orderNotices,setOrderNotices]=useState([]);
    const favoriteKey = 'pastil_favorites_' + (user?.role === 'customer' ? user.id : 'guest');
    useEffect(()=>{
        let active=true;setAddresses([]);setFavoriteIds([]);setPreferencesReady(false);
        if(user?.role==='customer') customerApi.preferences().then(data=>{if(active){setAddresses(data.addresses);setFavoriteIds(data.favorites);setPreferencesReady(true)}}).catch(e=>{if(active)showToast(e.message,'error')});
        else {try{setFavoriteIds(JSON.parse(localStorage.getItem(favoriteKey)||'[]'))}catch{}setPreferencesReady(true)}
        return ()=>{active=false};
    },[favoriteKey,user?.role]);
    const toggleFavorite=async id=>{
        if(!preferencesReady||favoriteSaving)return;
        const next=favoriteIds.includes(id)?favoriteIds.filter(x=>x!==id):[...favoriteIds,id];
        if(user?.role==='customer') {setFavoriteSaving(true);try{const data=await customerApi.favorites(next);setFavoriteIds(data.favorites)}catch(e){showToast(e.message,'error')}finally{setFavoriteSaving(false)}}
        else {setFavoriteIds(next);localStorage.setItem(favoriteKey,JSON.stringify(next))}
    };
    useEffect(()=>{
        setOrderNotices([]);if(user?.role!=='customer')return;
        let active=true, previous=null, busy=false;
        const poll=async()=>{if(busy||document.hidden)return;busy=true;try{const orders=await ordersApi.getAll();if(!active)return;const snapshot=new Map(orders.map(o=>[o.id,o.order_status]));if(previous){const changes=orders.filter(o=>previous.has(o.id)&&previous.get(o.id)!==o.order_status);if(changes.length){setOrderNotices(old=>[...changes.map(o=>({id:o.id,number:o.order_number,status:o.order_status,at:Date.now()})),...old].slice(0,20));showToast(`${changes[0].order_number}: ${changes[0].order_status.replaceAll('_',' ')}`,'info')}}previous=snapshot}catch{}finally{busy=false}};
        poll();const timer=setInterval(poll,15000);return()=>{active=false;clearInterval(timer)};
    },[user?.id,user?.role]);
    useEffect(()=>{localStorage.setItem('pastil_guest_orders',JSON.stringify(guestOrders))},[guestOrders]);
    const refreshSettings = () => settingsApi.get().then(s=>s&&setStoreSettings(s)).catch(()=>{});
    useEffect(()=>{let busy=false;const poll=async()=>{if(busy||document.hidden)return;busy=true;try{await refreshSettings()}finally{busy=false}};poll();const t=setInterval(poll,30000);document.addEventListener('visibilitychange',poll);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',poll)}},[]);
    useEffect(()=>{document.title=storeSettings.name+' | Order Online';const icon=document.querySelector('link[rel="icon"]');if(icon)icon.href=imageSource(storeSettings.logo_url||defaultLogo)},[storeSettings]);
    // Modals
    const [detailProduct, setDetailProduct] = useState(null);
    const [quantityProduct, setQuantityProduct] = useState(null);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [trackedOrder, setTrackedOrder] = useState(null);
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    // Toast
    const [toast, setToast] = useState(null);

    const showToast = (message, type = 'info') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 4000);
    };

    useEffect(()=>{window.scrollTo(0,0)},[activeView]);

    // Save cart
    useEffect(() => {
        localStorage.setItem('pastil_cart', JSON.stringify(cart));
    }, [cart]);

    // Initial data fetch
    const loadData = async () => {
        setLoadingData(true); setLoadError('');
        try {
            const [prods, cats, sups, revs, lowAlerts] = await Promise.all([
                productsApi.getAll(),
                categoriesApi.getAll(),
                ['admin', 'staff'].includes(user?.role) ? suppliersApi.getAll() : Promise.resolve([]),
                reviewsApi.getAll(),
                ['admin', 'staff'].includes(user?.role) ? inventoryApi.getLowStock().catch(() => []) : Promise.resolve([]),
            ]);

            setProducts(prods || []);
            setCart(prev=>prev.map(item=>{const fresh=(prods||[]).find(p=>p.id===item.product.id);return fresh&&fresh.is_active&&fresh.stock_quantity>0?{product:fresh,quantity:Math.min(item.quantity,fresh.stock_quantity)}:null}).filter(Boolean));
            setCategories(cats || []);
            setSuppliers(sups || []);
            setReviews(revs || []);
            setLowStockCount(Array.isArray(lowAlerts) ? lowAlerts.length : 0);
        } catch (err) {
            console.error('Failed to load initial data:', err);
            setLoadError(err.message || 'Unable to load the store.');
        } finally {setLoadingData(false);}
    };

    useEffect(() => {
        loadData();
    }, [user?.role]);

    // Local storage is only a cache; the API determines the actual authenticated role.
    useEffect(() => {
        if (!localStorage.getItem('pastil_auth_token')) {
            localStorage.removeItem('pastil_user');
            setUser(null);
            return;
        }
        let cancelled = false;
        authApi.me().then((account) => {
            if (cancelled) return;
            setUser(account);
            localStorage.setItem('pastil_user', JSON.stringify(account));
            setActiveView(['admin', 'staff'].includes(account.role) ? 'admin' : 'storefront');
        }).catch(() => {
            if (cancelled) return;
            localStorage.removeItem('pastil_auth_token');
            localStorage.removeItem('pastil_user');
            setUser(null);
            setActiveView('storefront');
        });
        return () => { cancelled = true; };
    }, []);

    // Filtered products for storefront
    const publicProducts = products.filter(p=>p.is_active !== false && Number(p.is_active)!==0);
    const filteredProducts = publicProducts.filter((p) => {
        const matchesCategory =
            selectedCategory === 'all' ||
            p.category?.slug === selectedCategory ||
            p.category?.name.toLowerCase() === selectedCategory.toLowerCase();

        const matchesSearch =
            !searchQuery ||
            p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.description?.toLowerCase().includes(searchQuery.toLowerCase());

        return matchesCategory && matchesSearch && (!favoritesOnly || favoriteIds.includes(p.id)) && (!availableOnly || Number(p.stock_quantity)>0);
    }).sort((a,b)=>sort==='price_asc'?a.price-b.price:sort==='price_desc'?b.price-a.price:sort==='popular'?(b.popularity||0)-(a.popularity||0):sort==='available'?b.stock_quantity-a.stock_quantity:0);
    const openTracker = order => {setTrackedOrder(order);setTrackingError('');setTrackerOpen(true);};
    useEffect(()=>{
        if(!trackerOpen || !trackedOrder?.id) return;
        let active=true,busy=false;const id=trackedOrder.id, token=trackedOrder.guest_token;
        const poll=async()=>{if(busy||document.hidden)return;busy=true;try{const next=token?await ordersApi.guestTrack(id,token):await ordersApi.getOne(id);if(active){setTrackedOrder({...next,guest_token:token});setTrackingError('')}}catch(e){if(active)setTrackingError(e.message)}finally{busy=false}};
        poll();const timer=setInterval(poll,5000);return()=>{active=false;clearInterval(timer)};
    },[trackerOpen,trackedOrder?.id,trackedOrder?.guest_token]);
    const reorder=order=>{const items=(order.items||[]).map(i=>{const p=publicProducts.find(p=>p.id===i.product_id);return p&&p.stock_quantity>0?{product:p,quantity:Math.min(i.quantity,p.stock_quantity)}:null}).filter(Boolean);if(!items.length){showToast('None of these items are currently available.','error');return;}setCart(prev=>{const map=new Map(prev.map(i=>[i.product.id,i]));items.forEach(i=>{const old=map.get(i.product.id);map.set(i.product.id,{...i,quantity:Math.min(i.product.stock_quantity,i.quantity+(old?.quantity||0))})});return [...map.values()]});setIsCartOpen(true);showToast('Available items added at current prices. Quantities may be limited by stock.','success')};

    // Cart actions
    const handleQuickAdd = (product) => {
        if (Number(product.stock_quantity) <= 0) {
            showToast('Sorry, this item is sold out.', 'error');
            return;
        }
        setQuantityProduct(product);
    };

    const handleConfirmAddToCart = (product, qty) => {
        setCart((prev) => {
            const existingIndex = prev.findIndex((item) => item.product.id === product.id);
            if (existingIndex > -1) {
                const updated = [...prev];
                const newQty = Math.min(product.stock_quantity, updated[existingIndex].quantity + qty);
                updated[existingIndex] = { ...updated[existingIndex], quantity: newQty };
                return updated;
            } else {
                return [...prev, { product, quantity: qty }];
            }
        });
        showToast(`Added ${qty}x ${product.name} to cart`, 'success');
    };

    const handleUpdateCartQty = (productId, newQty) => {
        if (newQty <= 0) {
            handleRemoveCartItem(productId);
            return;
        }
        setCart((prev) =>
            prev.map((item) =>
                item.product.id === productId ? { ...item, quantity: Math.min(newQty, Number(products.find(p=>p.id===productId)?.stock_quantity ?? item.product.stock_quantity)) } : item
            )
        );
    };

    const handleRemoveCartItem = (productId) => {
        setCart((prev) => prev.filter((item) => item.product.id !== productId));
        showToast('Item removed from cart', 'info');
    };

    const handleOrderPlaced = (newOrder, token) => {
        setCart([]);
        setIsCheckoutOpen(false);
        if(token) setGuestOrders(prev=>[{id:newOrder.id,token},...prev.filter(o=>o.id!==newOrder.id)]);
        openTracker({...newOrder,guest_token:token});
        loadData(); // refresh stock numbers
    };

    const handleAuthSuccess = (loggedInUser) => {
        setTrackedOrder(null); setTrackerOpen(false); setIsCartOpen(false); setIsCheckoutOpen(false); setDetailProduct(null); setQuantityProduct(null);
        setUser(loggedInUser);
        if (loggedInUser.role === 'admin') {
            setActiveView('admin');
            showToast(`Directed to Admin & DB Control Center (${loggedInUser.name})`, 'success');
        } else if (loggedInUser.role === 'staff') {
            setActiveView('admin');
            showToast(`Directed to Staff Operations Station (${loggedInUser.name})`, 'success');
        } else if (loggedInUser.role === 'driver') {
            setActiveView('storefront'); // DriverPortal is rendered directly for this role.
            showToast(`Welcome ${loggedInUser.name}! Your delivery workspace is ready.`, 'success');
        } else {
            setActiveView('storefront');
            showToast(`Welcome ${loggedInUser.name}! Ready to order Davao Pastil.`, 'success');
        }
    };

    const handleLogout = () => {
        if (localStorage.getItem('pastil_auth_token')) authApi.logout().catch(() => {});
        localStorage.removeItem('pastil_auth_token');
        localStorage.removeItem('pastil_user');
        setTrackedOrder(null); setTrackerOpen(false); setIsCartOpen(false); setIsCheckoutOpen(false); setDetailProduct(null); setQuantityProduct(null);
        setUser(null);
        setIsSettingsOpen(false);
        setActiveView('storefront');
        showToast('Logged out successfully', 'info');
    };

    const handleAccountUpdated = (updated) => {
        localStorage.setItem('pastil_user', JSON.stringify(updated));
        setUser(updated);
        showToast('Account settings saved', 'success');
    };

    const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    if (user?.role==='driver') return <>
        <DriverPortal key={user.id} user={user} storeSettings={storeSettings} onSettings={()=>setIsSettingsOpen(true)} onLogout={handleLogout}/>
        <AccountSettingsModal isOpen={isSettingsOpen} user={user} onClose={()=>setIsSettingsOpen(false)} addresses={[]} onUpdated={handleAccountUpdated} onLogout={handleLogout}/>
    </>;

    return (
        <div className="min-h-screen bg-[#fff7ed] flex flex-col font-sans">
            {/* Navbar */}
            <Navbar
                storeSettings={storeSettings}
                activeView={activeView}
                setActiveView={setActiveView}
                cartCount={totalCartCount}
                onOpenCart={() => setIsCartOpen(true)}
                user={user}
                onOpenAuth={() => setIsAuthModalOpen(true)}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onLogout={handleLogout}
                lowStockCount={lowStockCount}
                orderNotices={orderNotices} onClearNotices={()=>setOrderNotices([])}
            />

            {/* Main Content Area */}
            <main className="flex-1">
                {loadError && <div role="alert" className="max-w-7xl mx-auto p-4 text-red-800 bg-red-50">{loadError} <button className="underline font-bold" onClick={loadData}>Retry</button></div>}
                {loadingData && <div role="status" className="text-center p-2 text-orange-800 text-sm">Loading store data…</div>}
                {canShowOrderHistory ? <OrderHistory user={user} guestOrders={guestOrders} onTrack={openTracker} onReorder={reorder} onSignIn={()=>setIsAuthModalOpen(true)} storeName={storeSettings.name} onCancelled={loadData}/> : activeView !== 'admin' ? (
                    <Storefront
                        page={['menu','about','contact'].includes(activeView)?activeView:'home'}
                        onNavigate={setActiveView}
                        personalOrderView={personalOrderView}
                        products={activeView === 'menu' ? filteredProducts : publicProducts}
                        storeSettings={storeSettings} sort={sort} setSort={setSort} favoritesOnly={favoritesOnly} setFavoritesOnly={setFavoritesOnly} favoriteIds={favoriteIds} toggleFavorite={toggleFavorite} availableOnly={availableOnly} setAvailableOnly={setAvailableOnly}
                        categories={categories}
                        selectedCategory={selectedCategory}
                        setSelectedCategory={setSelectedCategory}
                        searchQuery={searchQuery}
                        setSearchQuery={setSearchQuery}
                        onAddToCart={handleQuickAdd}
                        onViewProduct={setDetailProduct}
                        onOpenCheckout={() => setIsCheckoutOpen(true)}
                        reviews={reviews}
                        cartCount={totalCartCount}
                    />
                ) : (
                    <Dashboard
                        storeSettings={storeSettings} onSettingsUpdated={setStoreSettings}
                        user={user}
                        products={products}
                        categories={categories}
                        suppliers={suppliers}
                        onRefreshAll={loadData}
                        showToast={showToast}
                        lowStockCount={lowStockCount}
                        onBackToStorefront={() => setActiveView('storefront')}
                    />
                )}
            </main>

            {/* Modals & Overlays */}
            <ProductDetailModal
                product={detailProduct}
                reviews={reviews}
                onClose={() => setDetailProduct(null)}
                onAddToCart={p=>{setDetailProduct(null);handleQuickAdd(p)}}
            />

            <QuantityModal
                product={quantityProduct}
                onClose={() => setQuantityProduct(null)}
                onConfirmAdd={handleConfirmAddToCart}
            />

            <CartDrawer
                storeSettings={storeSettings}
                isOpen={isCartOpen}
                onClose={() => setIsCartOpen(false)}
                cart={cart}
                onUpdateQuantity={handleUpdateCartQty}
                onRemoveItem={handleRemoveCartItem}
                onProceedCheckout={() => {setIsCartOpen(false);setIsCheckoutOpen(true)}}
            />

            <CheckoutModal
                storeSettings={storeSettings}
                isOpen={isCheckoutOpen}
                onClose={() => setIsCheckoutOpen(false)}
                cart={cart}
                user={user}
                addresses={addresses}
                onOrderPlaced={handleOrderPlaced}
                showToast={showToast}
            />

            <OrderTrackerModal
                isOpen={trackerOpen}
                onClose={() => setTrackerOpen(false)}
                trackingError={trackingError} storeName={storeSettings.name}
                order={trackedOrder}
                user={user}
                showToast={showToast}
                onOrderReviewSubmitted={loadData}
                onCancelled={o=>{setTrackedOrder(o);loadData()}}
            />

            <AuthModal
                storeSettings={storeSettings}
                isOpen={isAuthModalOpen}
                onClose={() => setIsAuthModalOpen(false)}
                onAuthSuccess={handleAuthSuccess}
                showToast={showToast}
            />

            <AccountSettingsModal
                isOpen={isSettingsOpen}
                user={user}
                onClose={() => setIsSettingsOpen(false)}
                addresses={addresses} onAddressesUpdated={setAddresses}
                onUpdated={handleAccountUpdated}
                onLogout={handleLogout}
            />

            {trackedOrder && !trackerOpen && activeView!=='admin' && <button className="fixed bottom-5 left-5 z-40 ui-button shadow-xl" onClick={()=>setTrackerOpen(true)}>Track latest order</button>}
            {/* Toast Banner */}
            {toast && (
                <div className="fixed bottom-6 right-6 z-50 animate-bounce">
                    <div className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold ${
                        toast.type === 'success'
                            ? 'bg-emerald-900 text-emerald-100 border-emerald-700'
                            : toast.type === 'error'
                            ? 'bg-red-900 text-red-100 border-red-700'
                            : 'bg-stone-900 text-stone-100 border-stone-800'
                    }`}>
                        {toast.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : toast.type === 'error' ? (
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                        ) : (
                            <Info className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        <span>{toast.message}</span>
                    </div>
                </div>
            )}
        </div>
    );
}
