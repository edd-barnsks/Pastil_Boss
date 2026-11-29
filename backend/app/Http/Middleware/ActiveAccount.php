<?php
namespace App\Http\Middleware;
use App\Models\Employee;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
class ActiveAccount {
 public function handle(Request $request, Closure $next) {
  $employee=$request->user();
  abort_if($employee instanceof Employee && !$employee->is_active,403,'This employee account is inactive.');
  $response=$next($request);
  if($employee instanceof Employee && in_array($request->method(),['POST','PUT','PATCH','DELETE']) && $response->isSuccessful() && !$request->is('api/auth/*')) {
   try { DB::table('employee_activity_logs')->insert(['employee_id'=>$employee->id,'employee_name'=>$employee->name,'action'=>$request->method(),'resource'=>substr($request->path(),0,255),'status'=>$response->getStatusCode(),'created_at'=>now()]); }
   catch(\Throwable $e){Log::warning('Employee activity log write failed.');}
  }
  return $response;
 }
}
