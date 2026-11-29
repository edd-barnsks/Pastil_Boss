<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::table('users', function(Blueprint $table) {
            $table->json('saved_addresses')->nullable();
            $table->json('favorite_products')->nullable();
            $table->string('profile_photo')->nullable();
        });
        Schema::table('orders', function(Blueprint $table) {
            $table->json('status_history')->nullable();
            $table->timestamp('estimated_delivery_at')->nullable();
        });
        Schema::table('store_settings', function(Blueprint $table) {
            $table->text('about_text')->nullable();
            $table->string('facebook_url')->nullable();
            $table->string('instagram_url')->nullable();
            $table->unsignedSmallInteger('delivery_minutes')->nullable();
        });
    }
    public function down(): void {
        Schema::table('users',fn(Blueprint $t)=>$t->dropColumn(['saved_addresses','favorite_products','profile_photo']));
        Schema::table('orders',fn(Blueprint $t)=>$t->dropColumn(['status_history','estimated_delivery_at']));
        Schema::table('store_settings',fn(Blueprint $t)=>$t->dropColumn(['about_text','facebook_url','instagram_url','delivery_minutes']));
    }
};
