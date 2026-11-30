<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Employee,Product,Supplier,User,Order};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Hash};
use Illuminate\Validation\Rule;
use Carbon\CarbonImmutable;
class ManagementController extends Controller {
 public function employees(){return Employee::orderBy('name')->get();}
 public function createEmployee(Request $r){
  $v=$r->validate(['name'=>'required|string|max:150','email'=>['required','email','max:150',Rule::unique('employees'),Rule::unique('users')],'role'=>'required|in:admin,staff,driver','password'=>['required','string','min:8','max:72',...(app()->isProduction()?['not_in:admin123,staff123,password123']:[])],'phone'=>'nullable|string|max:30']);
  $v['password']=Hash::make($v['password']);return response()->json(Employee::create($v),201);
 }
 public function updateEmployee(Request $r,Employee $employee){
  $v=$r->validate(['name'=>'required|string|max:150','email'=>['required','email','max:150',Rule::unique('employees')->ignore($employee->id),Rule::unique('users')],'role'=>'required|in:admin,staff,driver','is_active'=>'required|boolean','password'=>['nullable','string','min:8','max:72',...(app()->isProduction()?['not_in:admin123,staff123,password123']:[])],'phone'=>'nullable|string|max:30']);
  DB::transaction(function()use($r,$employee,$v){
   // Lock administrators in a stable order to protect the last active admin.
   $admins=Employee::where('role','admin')->orderBy('id')->lockForUpdate()->get();
   $target=Employee::whereKey($employee->id)->lockForUpdate()->firstOrFail();
   abort_if($target->id===$r->user()->id && (!$v['is_active']||$v['role']!=='admin'),422,'You cannot deactivate or demote yourself.');
   abort_if($target->role==='admin' && $target->is_active && (!$v['is_active']||$v['role']!=='admin') && $admins->where('is_active',true)->count()<=1,422,'Keep at least one active administrator.');
   $revoke=!$v['is_active']||$target->role!==$v['role']||!empty($v['password']);
   if(empty($v['password']))unset($v['password']);else $v['password']=Hash::make($v['password']);
   $target->update($v);if($revoke)$target->tokens()->delete();
  });return $employee->fresh();
 }
 public function adjust(Request $r){
  $v=$r->validate(['product_id'=>'required|exists:products,id','delta'=>'required|integer|between:-1000000,1000000|not_in:0','notes'=>'required|string|max:255']);
  return DB::transaction(function()use($r,$v){$p=Product::lockForUpdate()->findOrFail($v['product_id']);$before=$p->stock_quantity;$after=$before+$v['delta'];abort_if($after<0||$after>2147483647,422,'Adjustment would produce invalid stock.');$p->update(['stock_quantity'=>$after]);DB::table('inventory_logs')->insert(['product_id'=>$p->id,'movement_type'=>'adjustment','quantity'=>abs($v['delta']),'stock_before'=>$before,'stock_after'=>$after,'reference_type'=>'manual_adjustment','notes'=>$v['notes'],'performed_by'=>$r->user()->id,'created_at'=>now()]);return response()->json(['new_stock'=>$after]);});
 }
 public function purchase(Request $r){
  $v=$r->validate(['product_id'=>'required|exists:products,id','supplier_id'=>'required|exists:suppliers,id','quantity'=>'required|integer|min:1|max:1000000','unit_cost'=>'required|numeric|min:0|max:99999999','reference'=>'nullable|string|max:150']);
  return DB::transaction(function()use($r,$v){$p=Product::lockForUpdate()->findOrFail($v['product_id']);$s=Supplier::findOrFail($v['supplier_id']);$before=$p->stock_quantity;$after=$before+$v['quantity'];abort_if($after>2147483647,422,'Stock limit exceeded.');$id=DB::table('supplier_purchases')->insertGetId([...$v,'supplier_name'=>$s->name,'product_name'=>$p->name,'employee_id'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);$p->update(['stock_quantity'=>$after]);DB::table('inventory_logs')->insert(['product_id'=>$p->id,'movement_type'=>'restock','quantity'=>$v['quantity'],'stock_before'=>$before,'stock_after'=>$after,'reference_type'=>'supplier_purchase','reference_id'=>$id,'notes'=>'Supplier purchase: '.$s->id,'performed_by'=>$r->user()->id,'created_at'=>now()]);return response()->json(['id'=>$id,'new_stock'=>$after],201);});
 }
 public function purchases(Request $r){return DB::table('supplier_purchases')->when($r->filled('supplier_id'),fn($q)=>$q->where('supplier_id',$r->supplier_id))->orderByDesc('id')->paginate(25);}
 public function activity(Request $r){return DB::table('employee_activity_logs')->when($r->filled('employee_id'),fn($q)=>$q->where('employee_id',$r->employee_id))->orderByDesc('id')->paginate(30);}
 public function customers(Request $r){return User::select('id','name','email','phone','created_at')->withCount('orders')->withSum(['orders as paid_total'=>fn($q)=>$q->where('payment_status','paid')->where('order_status','<>','cancelled')],'total_amount')->when($r->filled('search'),fn($q)=>$q->where(fn($q)=>$q->where('name','like','%'.$r->search.'%')->orWhere('email','like','%'.$r->search.'%')))->orderBy('name')->paginate(25);}
 public function customerOrders(User $customer){return $customer->orders()->with('items.product:id,name')->orderByDesc('id')->paginate(25);}
 public function analytics(Request $r){
  $v=$r->validate(['from'=>'required|date_format:Y-m-d','to'=>'required|date_format:Y-m-d|after_or_equal:from']);
  $start=CarbonImmutable::parse($v['from'],'Asia/Manila')->startOfDay();$end=CarbonImmutable::parse($v['to'],'Asia/Manila')->endOfDay();abort_if($start->diffInDays($end)>366,422,'Select up to 366 days.');
  $tz=config('app.timezone','UTC');$a=$start->setTimezone($tz);$b=$end->setTimezone($tz);$days=(int)$start->startOfDay()->diffInDays($end->startOfDay())+1;
  $base=Order::query()->where('payment_status','paid')->where('order_status','<>','cancelled');$orders=(clone $base)->whereBetween('created_at',[$a,$b])->with('items.product.category')->get();
  $previous=(clone $base)->whereBetween('created_at',[$start->subDays($days)->setTimezone($tz),$start->subSecond()->setTimezone($tz)])->sum('total_amount');
  $daily=[];$products=[];$categories=[];$cost=0;$missing=0;
  foreach($orders as $o){$day=$o->created_at->copy()->setTimezone('Asia/Manila')->toDateString();$daily[$day]=($daily[$day]??0)+$o->total_amount;foreach($o->items as $i){$p=$i->product;$key=$i->product_id;$products[$key]??=['name'=>$p?->name??'Product '.$key,'quantity'=>0,'sales'=>0];$products[$key]['quantity']+=$i->quantity;$products[$key]['sales']+=$i->subtotal;$c=$p?->category?->name??'Uncategorized';$categories[$c]=($categories[$c]??0)+$i->subtotal;if($i->unit_cost===null)$missing+=$i->quantity;else $cost+=$i->unit_cost*$i->quantity;}}
  $rows=[];for($d=$start;$d->lte($end);$d=$d->addDay())$rows[]=['date'=>$d->toDateString(),'revenue'=>round($daily[$d->toDateString()]??0,2)];
  usort($products,fn($x,$y)=>$y['quantity']<=>$x['quantity']);$revenue=$orders->sum('total_amount');return ['revenue'=>$revenue,'previous_revenue'=>(float)$previous,'orders'=>$orders->count(),'known_cost'=>round($cost,2),'unknown_cost_units'=>$missing,'estimated_margin'=>$missing?null:round($revenue-$cost,2),'daily'=>$rows,'products'=>array_values($products),'categories'=>collect($categories)->map(fn($sales,$name)=>['name'=>$name,'sales'=>$sales])->values()];
 }
}
