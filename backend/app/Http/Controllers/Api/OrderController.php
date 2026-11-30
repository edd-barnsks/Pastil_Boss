<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class OrderController extends Controller
{
    public function index(Request $request)
    {
        $query = Order::with(['items.product', 'user', 'reviews']);
        $account = $request->user();
        abort_if($account instanceof Employee && $account->role==='driver',403,'Use the delivery portal.');

        // Never trust a caller-supplied user_id to grant access to other customers' orders.
        if (!($account instanceof Employee)) {
            $query->where('user_id', $account->id);
        }

        if ($request->filled('channel') && in_array($request->channel, ['online','walk_in'])) $query->where('channel', $request->channel);

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('order_status', $request->status);
        }

        if ($account instanceof Employee && $request->filled('user_id')) {
            $query->where('user_id', $request->user_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                  ->orWhere('customer_name', 'like', "%{$search}%")
                  ->orWhere('customer_phone', 'like', "%{$search}%");
            });
        }

        $orders = $query->orderBy('id', 'desc')->get();
        if ($account instanceof Employee) $orders->each(fn($o)=>$o->makeVisible(Order::DELIVERY_FIELDS));
        return response()->json($orders);
    }

    public function show(Request $request, $id)
    {
        abort_if($request->user() instanceof Employee && $request->user()->role==='driver',403,'Use the delivery portal.');
        $order = Order::with(['items.product.category', 'user', 'reviews'])->findOrFail($id);
        if ($request->user() instanceof Employee) $order->makeVisible(Order::DELIVERY_FIELDS);
        abort_unless($request->user() instanceof Employee || $order->user_id === $request->user()->id,
            403, 'You cannot access this order.');
        return response()->json($order);
    }

    private function guestToken(Order $order): string
    {
        return hash_hmac('sha256', 'guest-order:'.$order->id.':'.$order->order_number, (string) config('app.key'));
    }

    public function guestTrack(Request $request)
    {
        $data = $request->validate(['id'=>'required|integer','token'=>'required|string|size:64']);
        $order = Order::whereNull('user_id')->where('channel','online')->find($data['id']);
        abort_unless($order && hash_equals($this->guestToken($order), $data['token']), 404, 'Order not found.');
        return response()->json($order->load(['items.product:id,name,price,image_url','reviews']));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'customer_name' => 'required|string|max:150',
            'customer_phone' => 'required|string|max:50',
            'delivery_address' => 'required|string',
            'delivery_landmark' => 'nullable|string|max:255',
            'delivery_instructions' => 'nullable|string|max:500',
            'payment_method' => 'required|in:cod,gcash,card,cash',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|distinct|exists:products,id',
            'channel' => 'nullable|in:online,walk_in',
            'cash_received' => 'nullable|numeric|min:0',
            'items.*.quantity' => 'required|integer|min:1',
        ]);

        // Guest orders are unlinked; signed-in customer orders use the actual token.
        // Do not accept a forged user_id in request JSON.
        $authenticated = auth('sanctum')->user();
        abort_if($authenticated instanceof Employee && !$authenticated->is_active,403,'Employee account is inactive.');
        abort_if($authenticated instanceof Employee && $authenticated->role==='driver',403,'Delivery drivers cannot place orders.');
        $walkIn = ($validated['channel'] ?? 'online') === 'walk_in';
        abort_if($walkIn && !($authenticated instanceof Employee), 403);
        abort_if($walkIn && $validated['payment_method'] !== 'cash', 422, 'Walk-in checkout uses cash.');
        $userId = $authenticated instanceof User ? $authenticated->id : null;
        $orderNumber = 'ORD-' . strtoupper(Str::random(3)) . '-' . rand(1000, 9999);

        // Execute inside a database transaction with stock validation and row locking
        $order = DB::transaction(function () use ($validated, $userId, $orderNumber, $walkIn) {
            $subtotal = 0;
            $orderItemsData = [];

            // 1. Verify stock availability with Pessimistic Locking (SELECT ... FOR UPDATE)
            foreach (collect($validated['items'])->sortBy('product_id') as $item) {
                $product = Product::lockForUpdate()->find($item['product_id']);

                if (!$product || !$product->is_active) {
                    abort(422, "Product '{$product?->name}' is no longer available.");
                }

                if ($product->stock_quantity < $item['quantity']) {
                    abort(422, "Insufficient stock for '{$product->name}'. Available: {$product->stock_quantity}, Requested: {$item['quantity']}.");
                }

                $itemSubtotal = $product->price * $item['quantity'];
                $subtotal += $itemSubtotal;

                $orderItemsData[] = [
                    'product' => $product,
                    'quantity' => $item['quantity'],
                    'unit_price' => $product->price,
                    'subtotal' => $itemSubtotal,
                ];
            }

            $settings = DB::table('store_settings')->where('id',1)->first();
            abort_if(!$walkIn && !$settings->is_open,422,'The store is currently closed for online orders.');
            abort_if(!$walkIn && $subtotal < $settings->minimum_order,422,'Minimum online order is ₱'.$settings->minimum_order.'.');
            $discountAmount = $subtotal >= 500 ? 50.00 : 0.00;
            $serviceFee = $walkIn ? 0.00 : (float)$settings->delivery_fee;
            $totalAmount = max(0, $subtotal - $discountAmount + $serviceFee);

            abort_if($walkIn && ($validated['cash_received'] ?? 0) < $totalAmount, 422, 'Cash received is below the order total.');
            // 2. Create Order record
            $order = Order::create([
                'order_number' => $orderNumber,
                'channel' => $walkIn ? 'walk_in' : 'online',
                'user_id' => $userId,
                'customer_name' => $validated['customer_name'],
                'customer_phone' => $validated['customer_phone'],
                'delivery_address' => $validated['delivery_address'],
                'delivery_landmark' => $validated['delivery_landmark'] ?? null,
                'delivery_instructions' => $validated['delivery_instructions'] ?? null,
                'subtotal' => $subtotal,
                'discount_amount' => $discountAmount,
                'service_fee' => $serviceFee,
                'total_amount' => $totalAmount,
                'payment_method' => $validated['payment_method'],
                // Selecting GCash/card is not proof of payment; no gateway is integrated.
                'payment_status' => $walkIn ? 'paid' : 'pending',
                'order_status' => $walkIn ? 'delivered' : 'pending',
                'status_history' => [['status'=>$walkIn ? 'delivered' : 'pending','at'=>now()->toIso8601String()]],
                'estimated_delivery_at' => !$walkIn && ($minutes=DB::table('store_settings')->where('id',1)->value('delivery_minutes')) ? now()->addMinutes((int)$minutes) : null,
            ]);

            // 3. Insert Order Items
            // Note: The database trigger `trg_after_order_item_insert` will automatically
            // decrement the product stock quantity and create the inventory_logs record!
            foreach ($orderItemsData as $itemData) {
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $itemData['product']->id,
                    'quantity' => $itemData['quantity'],
                    'unit_price' => $itemData['unit_price'],
                    'unit_cost' => $itemData['product']->cost_price,
                    'subtotal' => $itemData['subtotal'],
                ]);
            }

            return $order;
        });

        if ($authenticated instanceof Employee) {try {DB::table('employee_activity_logs')->insert(['employee_id'=>$authenticated->id,'employee_name'=>$authenticated->name,'action'=>'POST','resource'=>'api/orders/'.$order->id,'status'=>201,'created_at'=>now()]);}catch(\Throwable $e){\Illuminate\Support\Facades\Log::warning('Order activity log write failed.');}}
        return response()->json([
            'message' => 'Order created successfully with database transaction and triggers.',
            'order' => $order->load(['items.product', 'user']),
            'guest_token' => !$walkIn && !$userId ? $this->guestToken($order) : null,
        ], 201);
    }

    public function customerCancel(Request $request, Order $order)
    {
        abort_unless($request->user() instanceof User && (int)$order->user_id === (int)$request->user()->id, 403, 'You cannot cancel this order.');
        DB::transaction(function () use ($order) {
            $locked = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->channel === 'online' && $locked->order_status === 'pending' && $locked->payment_status === 'pending', 422, 'Only unpaid orders awaiting preparation can be cancelled online. Contact the store otherwise.');
            foreach ($locked->items()->orderBy('product_id')->get() as $item) {
                $product = Product::whereKey($item->product_id)->lockForUpdate()->firstOrFail();
                $before = $product->stock_quantity;
                $product->update(['stock_quantity'=>$before+$item->quantity]);
                DB::table('inventory_logs')->insert(['product_id'=>$product->id,'movement_type'=>'return','quantity'=>$item->quantity,'stock_before'=>$before,'stock_after'=>$before+$item->quantity,'reference_type'=>'order_cancellation','reference_id'=>$locked->id,'notes'=>'Customer cancelled pending order','performed_by'=>null,'created_at'=>now()]);
            }
            $locked->update(['order_status'=>'cancelled','status_history'=>[...($locked->status_history ?? []),['status'=>'cancelled','at'=>now()->toIso8601String()]]]);
        });
        return response()->json(['order'=>$order->fresh()->load(['items.product','reviews'])]);
    }

    public function updateStatus(Request $request, Order $order)
    {
        $validated = $request->validate([
            'order_status' => 'required|in:pending,preparing,out_for_delivery,delivered,cancelled',
            'payment_status' => 'nullable|in:pending,paid,refunded',
            'expected_status'=>'nullable|in:pending,preparing,out_for_delivery,delivered,cancelled',
        ]);

        DB::transaction(function () use ($request, $order, $validated) {
            $lockedOrder = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();

            abort_if(isset($validated['expected_status']) && $validated['expected_status']!==$lockedOrder->order_status,409,'Order was updated by another employee. Refresh and try again.');
            unset($validated['expected_status']);
            abort_if(($validated['payment_status']??null)==='paid' && $validated['order_status']==='cancelled',422,'Cannot mark a cancelled order paid.');
            abort_if(($validated['payment_status']??null)==='refunded' && $request->user()->role!=='admin',403,'Only administrators may record refunds.');
            abort_if($lockedOrder->payment_status==='paid' && $validated['order_status']==='cancelled' && ($validated['payment_status']??null)!=='refunded',422,'Paid orders require an administrator to handle the refund before cancellation.');
            abort_if($lockedOrder->order_status==='delivered' && $validated['order_status']!=='delivered',422,'Delivered orders cannot be reopened.');
            if ($lockedOrder->order_status === 'cancelled' && $validated['order_status'] !== 'cancelled') {
                abort(422, 'A cancelled order cannot be reopened automatically. Place a new order instead.');
            }
            if ($lockedOrder->order_status === 'delivered' && $validated['order_status'] === 'cancelled') {
                abort(422, 'Delivered orders require a separate refund or return process.');
            }

            // The insert trigger removes stock once at checkout. Return it exactly
            // once when an order is cancelled; preserve an audit trail.
            if ($lockedOrder->order_status !== 'cancelled' && $validated['order_status'] === 'cancelled') {
                foreach ($lockedOrder->items as $item) {
                    $product = Product::whereKey($item->product_id)->lockForUpdate()->firstOrFail();
                    $before = $product->stock_quantity;
                    $product->update(['stock_quantity' => $before + $item->quantity]);

                    DB::table('inventory_logs')->insert([
                        'product_id' => $product->id,
                        'movement_type' => 'return',
                        'quantity' => $item->quantity,
                        'stock_before' => $before,
                        'stock_after' => $before + $item->quantity,
                        'reference_type' => 'order_cancellation',
                        'reference_id' => $lockedOrder->id,
                        'notes' => 'Stock restored after order cancellation',
                        'performed_by' => $request->user()->id,
                        'created_at' => now(),
                    ]);
                }
            }
            if ($lockedOrder->order_status !== $validated['order_status']) {
                $validated['status_history'] = [...($lockedOrder->status_history ?? []), ['status'=>$validated['order_status'],'at'=>now()->toIso8601String()]];
            }
            $lockedOrder->update($validated);
            if ($lockedOrder->order_status==='delivered' && $lockedOrder->delivery_issue!==null) $lockedOrder->forceFill(['delivery_issue'=>null,'delivery_issue_at'=>null])->save();
        });

        return response()->json([
            'message' => 'Order status updated successfully',
            'order' => $order->fresh()->load('items.product'),
        ]);
    }
}
