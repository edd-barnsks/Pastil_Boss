<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Employee,Order};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeliveryController extends Controller {
    private function driver(Request $r): Employee {
        $account=$r->user();
        abort_unless($account instanceof Employee && $account->role==='driver' && $account->is_active,403,'Delivery drivers only.');
        return $account;
    }
    public function drivers(){
        return Employee::where('role','driver')->where('is_active',true)->orderBy('name')->get(['id','name']);
    }
    public function assign(Request $r, Order $order){
        $v=$r->validate(['driver_id'=>'present|nullable|integer','expected_driver_id'=>'present|nullable|integer','expected_status'=>'required|in:pending,preparing,out_for_delivery']);
        return DB::transaction(function()use($v,$order){
            if($v['driver_id']!==null){
                $driver=Employee::whereKey($v['driver_id'])->lockForUpdate()->first();
                abort_unless($driver && $driver->role==='driver' && $driver->is_active,422,'Choose an active delivery driver.');
            }
            $locked=Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->channel==='online' && in_array($locked->order_status,['pending','preparing','out_for_delivery']),422,'Only active online orders can be assigned.');
            abort_if((int)$locked->driver_id!==(int)$v['expected_driver_id'] || $locked->order_status!==$v['expected_status'],409,'Order changed. Refresh and try again.');
            if((int)$locked->driver_id!==(int)$v['driver_id']){
                $locked->forceFill(['driver_id'=>$v['driver_id'],'driver_assigned_at'=>$v['driver_id']===null?null:now()])->save();
            }
            return response()->json(['order'=>$locked->makeVisible(Order::DELIVERY_FIELDS)]);
        });
    }
    private function payload(Order $o): array {
        $active=!in_array($o->order_status,['delivered','cancelled']);
        return [
            'id'=>$o->id,'order_number'=>$o->order_number,'order_status'=>$o->order_status,
            'total_amount'=>$o->total_amount,'payment_method'=>$o->payment_method,'payment_status'=>$o->payment_status,
            'assigned_at'=>$o->driver_assigned_at,'status_history'=>$o->status_history,
            'delivery_issue'=>$active?$o->delivery_issue:null,'delivery_issue_at'=>$active?$o->delivery_issue_at:null,
            'estimated_delivery_at'=>$o->estimated_delivery_at,
            'customer_name'=>$active?$o->customer_name:null,'customer_phone'=>$active?$o->customer_phone:null,
            'delivery_address'=>$active?$o->delivery_address:null,'delivery_landmark'=>$active?$o->delivery_landmark:null,
            'delivery_instructions'=>$active?$o->delivery_instructions:null,
            'items'=>$active?$o->items->map(fn($i)=>['name'=>$i->product?->name??'Product','quantity'=>$i->quantity])->values():[],
        ];
    }
    public function index(Request $r){
        $driver=$this->driver($r);
        $base=Order::where('driver_id',$driver->id)->where('channel','online');
        $active=(clone $base)->whereIn('order_status',['pending','preparing','out_for_delivery'])->with('items.product:id,name')->orderBy('id')->get();
        $history=(clone $base)->whereIn('order_status',['delivered','cancelled'])->orderByDesc('updated_at')->limit(50)->get();
        return ['active'=>$active->map(fn($o)=>$this->payload($o)), 'history'=>$history->map(fn($o)=>$this->payload($o))];
    }
    public function update(Request $r, Order $order){
        $driver=$this->driver($r);
        $v=$r->validate(['action'=>'required|in:pickup,deliver,issue','expected_status'=>'required|in:pending,preparing,out_for_delivery','cash_collected'=>'nullable|boolean','issue'=>'required_if:action,issue|nullable|string|max:500']);
        return DB::transaction(function()use($driver,$order,$v){
            $account=Employee::whereKey($driver->id)->lockForUpdate()->firstOrFail();
            abort_unless($account->role==='driver' && $account->is_active,403);
            $o=Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($o->channel==='online' && (int)$o->driver_id===(int)$driver->id,404,'Delivery not assigned to you.');
            abort_if($o->order_status!==$v['expected_status'],409,'Order changed. Refresh and try again.');
            if($v['action']==='issue'){
                abort_unless(in_array($o->order_status,['preparing','out_for_delivery']),422,'This delivery is not active yet.');
                $o->forceFill(['delivery_issue'=>$v['issue'],'delivery_issue_at'=>now()])->save();
            }else{
                $next=$v['action']==='pickup'?'out_for_delivery':'delivered';
                abort_unless($o->order_status===($v['action']==='pickup'?'preparing':'out_for_delivery'),422,'Complete the previous stage first.');
                if($next==='delivered' && $o->payment_method==='cod' && $o->payment_status==='pending'){
                    abort_unless($v['cash_collected']??false,422,'Confirm the full cash-on-delivery amount was received first.');
                    $o->payment_status='paid';
                }
                abort_if($next==='delivered' && $o->payment_status==='refunded',422,'Contact the store about this refunded order.');
                $o->order_status=$next;
                $o->status_history=[...($o->status_history??[]),['status'=>$next,'at'=>now()->toIso8601String()]];
                if($next==='delivered'){$o->delivery_issue=null;$o->delivery_issue_at=null;}
                $o->save();
            }
            return ['delivery'=>$this->payload($o->load('items.product:id,name'))];
        });
    }
}
