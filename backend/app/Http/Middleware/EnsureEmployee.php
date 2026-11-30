<?php

namespace App\Http\Middleware;

use App\Models\Employee;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureEmployee
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user() instanceof Employee && in_array($request->user()->role, ['admin', 'staff'], true), 403, 'Employees only.');
        return $next($request);
    }
}
