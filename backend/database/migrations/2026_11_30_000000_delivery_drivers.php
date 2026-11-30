<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
return new class extends Migration {
 public function up(): void {
  DB::statement("ALTER TABLE employees MODIFY role ENUM('admin','staff','driver') NOT NULL DEFAULT 'staff'");
  Schema::table('orders',function(Blueprint $t){
   $t->foreignId('driver_id')->nullable()->constrained('employees')->nullOnDelete();
   $t->timestamp('driver_assigned_at')->nullable();
   $t->text('delivery_issue')->nullable();
   $t->timestamp('delivery_issue_at')->nullable();
   $t->index(['driver_id','order_status']);
  });
 }
 public function down(): void {
  if(DB::table('employees')->where('role','driver')->exists() || DB::table('orders')->whereNotNull('driver_id')->exists()) throw new RuntimeException('Delivery records exist. Restore your pre-upgrade backup instead.');
  Schema::table('orders',function(Blueprint $t){$t->dropForeign(['driver_id']);$t->dropIndex(['driver_id','order_status']);$t->dropColumn('driver_id');$t->dropColumn(['driver_assigned_at','delivery_issue','delivery_issue_at']);});
  DB::statement("ALTER TABLE employees MODIFY role ENUM('admin','staff') NOT NULL DEFAULT 'staff'");
 }
};
