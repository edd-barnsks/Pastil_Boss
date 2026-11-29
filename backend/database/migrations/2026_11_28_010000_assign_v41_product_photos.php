<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        $photos = [
            'beef-pastil' => ['beef pastil'],
            'chicken-pastil' => ['chicken pastil'],
            'combo-box' => ['combo box'],
            'cream-ice' => ['cream ice'],
            'family-pack' => ['family pack'],
            'spiced-pastil-sambal' => ['spiced pastil sambal', 'spiced pastil sambal jar', 'spiced pastil sambal jar (200g)'],
            'spicy-tuna-pastil' => ['spicy tuna pastil', 'spicy tuna rice'],
            'tuna-pastil' => ['tuna pastil'],
        ];

        // This is a one-time data update, not a seeder. Existing product IDs and stock remain intact.
        DB::transaction(function () use ($photos) {
            foreach ($photos as $slug => $names) {
                DB::table('products')
                    ->whereIn(DB::raw('LOWER(TRIM(name))'), $names)
                    ->update(['image_url' => '/images/products/menu-v41/'.$slug.'.webp']);
            }
        });
    }

    public function down(): void
    {
        // Previous image URLs are user-specific. Do not overwrite later edits or guess old values.
        // Restore the previous URLs from a pre-upgrade backup if reversing this data update.
    }
};
