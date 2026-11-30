<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CustomerPreferencesController;
use App\Http\Controllers\Api\StoreSettingsController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\DatabaseToolsController;

// Public browsing, sign-in and guest checkout.
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:registration');
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::apiResource('products', ProductController::class)->only(['index', 'show']);
Route::apiResource('categories', CategoryController::class)->only(['index', 'show']);
Route::get('/reviews', [ReviewController::class, 'index']);
Route::post('/orders', [OrderController::class, 'store'])->middleware('throttle:checkout');
Route::post('/orders/guest-track', [OrderController::class, 'guestTrack'])->middleware('throttle:60,1');
Route::get('/store-settings', [StoreSettingsController::class, 'show']);

Route::middleware(['auth:sanctum', \App\Http\Middleware\ActiveAccount::class])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::patch('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('/auth/password', [AuthController::class, 'changePassword']);

    Route::get('/customer/preferences', [CustomerPreferencesController::class, 'show']);
    Route::put('/customer/addresses', [CustomerPreferencesController::class, 'addresses']);
    Route::put('/customer/favorites', [CustomerPreferencesController::class, 'favorites']);
    Route::post('/customer/photo', [CustomerPreferencesController::class, 'photo']);
    Route::delete('/customer/photo', [CustomerPreferencesController::class, 'removePhoto']);
    Route::post('/orders/{order}/cancel', [OrderController::class, 'customerCancel']);

    // Customers can only read their orders; staff may read all.
    Route::get('/orders', [OrderController::class, 'index']);
    Route::get('/orders/{id}', [OrderController::class, 'show']);
    Route::post('/reviews', [ReviewController::class, 'store']);

    Route::get('/deliveries', [\App\Http\Controllers\Api\DeliveryController::class, 'index']);
    Route::patch('/deliveries/{order}', [\App\Http\Controllers\Api\DeliveryController::class, 'update']);

    Route::middleware('employee')->group(function () {
        Route::get('/delivery-drivers', [\App\Http\Controllers\Api\DeliveryController::class, 'drivers']);
        Route::patch('/orders/{order}/driver', [\App\Http\Controllers\Api\DeliveryController::class, 'assign']);
        Route::apiResource('suppliers', SupplierController::class)->only(['index', 'show']);
        Route::patch('/orders/{order}/status', [OrderController::class, 'updateStatus']);
        Route::get('/inventory/logs', [InventoryController::class, 'index']);
        Route::get('/inventory/low-stock', [InventoryController::class, 'lowStockAlerts']);
    });

    Route::middleware('admin')->group(function () {
        Route::get('/management/employees', [\App\Http\Controllers\Api\ManagementController::class,'employees']);
        Route::post('/management/employees', [\App\Http\Controllers\Api\ManagementController::class,'createEmployee']);
        Route::put('/management/employees/{employee}', [\App\Http\Controllers\Api\ManagementController::class,'updateEmployee']);
        Route::post('/management/adjustments', [\App\Http\Controllers\Api\ManagementController::class,'adjust']);
        Route::get('/management/purchases', [\App\Http\Controllers\Api\ManagementController::class,'purchases']);
        Route::post('/management/purchases', [\App\Http\Controllers\Api\ManagementController::class,'purchase']);
        Route::get('/management/activity', [\App\Http\Controllers\Api\ManagementController::class,'activity']);
        Route::get('/management/customers', [\App\Http\Controllers\Api\ManagementController::class,'customers']);
        Route::get('/management/customers/{customer}/orders', [\App\Http\Controllers\Api\ManagementController::class,'customerOrders']);
        Route::get('/management/analytics', [\App\Http\Controllers\Api\ManagementController::class,'analytics']);

        Route::post('/images', [StoreSettingsController::class, 'upload']);
        Route::apiResource('products', ProductController::class)->except(['index', 'show']);
        Route::post('/inventory/restock', [InventoryController::class, 'restock']);
        Route::put('/store-settings', [StoreSettingsController::class, 'update']);
        Route::apiResource('categories', CategoryController::class)->except(['index', 'show']);
        Route::apiResource('suppliers', SupplierController::class)->except(['index', 'show']);

        Route::prefix('reports')->group(function () {
            Route::get('/sales', [ReportController::class, 'salesSummary']);
            Route::get('/low-stock', [ReportController::class, 'lowStockReport']);
            Route::get('/product-performance', [ReportController::class, 'productPerformanceReport']);
            Route::get('/customers', [ReportController::class, 'customerSpendingReport']);
        });

        Route::prefix('db')->group(function () {
            Route::get('/schema', [DatabaseToolsController::class, 'getSystemSchema']);
            Route::get('/optimization', [DatabaseToolsController::class, 'demonstrateQueryOptimization']);
            Route::post('/transaction-demo', [DatabaseToolsController::class, 'demonstrateTransaction']);
        });
    });
});
