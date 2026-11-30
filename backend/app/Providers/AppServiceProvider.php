<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('login', fn (Request $r) => [
            Limit::perMinute(20)->by('login-ip:'.$r->ip()),
            Limit::perMinute(6)->by('login-email:'.hash('sha256', strtolower(is_string($r->input('email')) ? $r->input('email') : '')).'|'.$r->ip()),
        ]);
        RateLimiter::for('registration', fn (Request $r) => Limit::perMinute(8)->by('register:'.$r->ip()));
        RateLimiter::for('checkout', fn (Request $r) => Limit::perMinute(30)->by('checkout:'.$r->ip()));
    }
}
