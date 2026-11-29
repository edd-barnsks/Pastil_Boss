<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('employees', function(Blueprint $t){$t->boolean('is_active')->default(true);});
  Schema::table('categories', function(Blueprint $t){$t->string('image_url',2048)->nullable();$t->unsignedInteger('display_order')->default(0);});
  Schema::table('store_settings', function(Blueprint $t){$t->decimal('delivery_fee',10,2)->default(0);$t->decimal('minimum_order',10,2)->default(0);$t->boolean('is_open')->default(true);});
  Schema::table('order_items', function(Blueprint $t){$t->decimal('unit_cost',10,2)->nullable();});
  Schema::create('supplier_purchases',function(Blueprint $t){$t->id();$t->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();$t->foreignId('product_id')->nullable()->constrained()->nullOnDelete();$t->string('supplier_name');$t->string('product_name');$t->unsignedInteger('quantity');$t->decimal('unit_cost',10,2);$t->string('reference',150)->nullable();$t->foreignId('employee_id')->nullable()->constrained()->nullOnDelete();$t->timestamps();});
  Schema::create('employee_activity_logs',function(Blueprint $t){$t->id();$t->foreignId('employee_id')->nullable()->constrained()->nullOnDelete();$t->string('employee_name');$t->string('action');$t->string('resource');$t->unsignedSmallInteger('status');$t->timestamp('created_at')->useCurrent()->index();});
 }
 public function down(): void {
  Schema::dropIfExists('employee_activity_logs');Schema::dropIfExists('supplier_purchases');
  Schema::table('order_items',fn(Blueprint $t)=>$t->dropColumn('unit_cost'));
  Schema::table('store_settings',fn(Blueprint $t)=>$t->dropColumn(['delivery_fee','minimum_order','is_open']));
  Schema::table('categories',fn(Blueprint $t)=>$t->dropColumn(['image_url','display_order']));
  Schema::table('employees',fn(Blueprint $t)=>$t->dropColumn('is_active'));
 }
};
