<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
return new class extends Migration {
    public function up(): void {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('channel', 16)->default('online')->index();
        });
        Schema::create('store_settings', function (Blueprint $table) {
            $table->id();
            $table->string('name')->default('Pastil Rice Davao');
            $table->string('logo_url')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('address')->default('Davao City, Philippines');
            $table->string('hours')->nullable();
        });
        DB::table('store_settings')->insert(['id' => 1, 'name' => 'Pastil Rice Davao', 'address' => 'Davao City, Philippines']);
    }
    public function down(): void {
        Schema::dropIfExists('store_settings');
        Schema::table('orders', function (Blueprint $table) { $table->dropColumn('channel'); });
    }
};
