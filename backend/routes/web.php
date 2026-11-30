<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    $entry = public_path('storefront.html');
    if (is_file($entry)) {
        return response()->file($entry, ['Content-Type'=>'text/html; charset=UTF-8', 'Cache-Control'=>'no-cache, private']);
    }
    if (app()->environment('local','testing')) {
        return response()->json(['status'=>'online','message'=>'Start the React development server on port 5173, or run npm run build:deploy.']);
    }
    abort(503, 'The storefront has not been published yet.');
});
