<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// These commands are deliberately manual; no passwords or tokens are printed.
Artisan::command('oten:reset-password {email}', function () {
    $email = $this->argument('email');
    $account = \App\Models\Employee::where('email',$email)->first()
        ?? \App\Models\User::where('email',$email)->first();
    if (!$account) { $this->error('Account not found.'); return 1; }
    $password = $this->secret('New password (12–72 bytes)');
    if (!is_string($password) || strlen($password)<12 || strlen($password)>72 || $password!==$this->secret('Confirm new password')) {
        $this->error('Passwords must match and meet the length requirement.'); return 1;
    }
    \Illuminate\Support\Facades\DB::transaction(function () use ($account,$password) {
        $account->update(['password'=>\Illuminate\Support\Facades\Hash::make($password)]);
        $account->tokens()->delete();
    });
    $this->info('Password reset and API tokens revoked.'); return 0;
})->purpose('Reset an existing account password securely before hosting');

Artisan::command('oten:revoke-sessions', function () {
    if (!$this->confirm('Revoke ALL API tokens and database sessions for this database?')) return 1;
    \Illuminate\Support\Facades\DB::table('personal_access_tokens')->delete();
    \Illuminate\Support\Facades\DB::table('sessions')->delete();
    $this->info('All users must sign in again.'); return 0;
})->purpose('Remove imported development sessions before first public launch');

Artisan::command('oten:deployment-check', function () {
    $ok = true;
    $check = function ($condition,$message) use (&$ok) {
        if ($condition) $this->info('PASS: '.$message);
        else { $this->error('FAIL: '.$message); $ok=false; }
    };
    $check(app()->isProduction() && !config('app.debug'), 'Production environment, debugging off');
    $check(str_starts_with((string)config('app.url'),'https://'), 'APP_URL uses HTTPS');
    $check((bool)config('app.key'), 'Application key configured');
    $check((bool)config('session.secure'), 'Secure session cookie');
    $check(is_file(public_path('storefront.html')) && is_dir(public_path('assets')) && is_file(public_path('images/branding/logo.png')), 'Compiled React and branding assets published');
    $check(realpath(public_path('storage')) !== false && realpath(public_path('storage')) === realpath(storage_path('app/public')), 'Public storage points to the current release');
    foreach ([storage_path('app/public'), storage_path('framework/cache/data'), storage_path('framework/sessions'), storage_path('framework/views'), storage_path('logs'), bootstrap_path('cache')] as $dir) {
        $check(is_dir($dir) && is_writable($dir), 'Writable '.str_replace(base_path().'/', '', $dir));
    }
    $tmp = ini_get('upload_tmp_dir') ?: sys_get_temp_dir();
    $check(is_dir($tmp) && is_writable($tmp), 'PHP temporary upload directory (CLI)');
    $check(extension_loaded('fileinfo') && extension_loaded('pdo_mysql'), 'Fileinfo and PDO MySQL extensions');
    try {
        $db = \Illuminate\Support\Facades\DB::connection();
        $this->line('Database engine: '.$db->selectOne('SELECT VERSION() AS version')->version);
        $applied = $db->table('migrations')->pluck('migration')->all();
        foreach (glob(database_path('migrations/*.php')) as $file) $check(in_array(basename($file,'.php'),$applied,true), 'Migration '.basename($file,'.php'));
        $triggers = $db->select('SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()');
        $routines = $db->select('SELECT ROUTINE_NAME AS name FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()');
        $views = $db->select('SELECT TABLE_NAME AS name FROM information_schema.VIEWS WHERE TABLE_SCHEMA = DATABASE()');
        foreach ([[$triggers,['trg_prevent_negative_stock','trg_product_price_audit','trg_after_order_item_insert']],[$routines,['fn_CalculateCustomerTotalSpent','fn_GetProductStockStatus','sp_RestockProduct','sp_ProcessOrder']],[$views,['vw_sales_summary','vw_low_stock_alerts','vw_product_performance']]] as [$rows,$names]) {
            $found = array_map(fn($r)=>strtolower($r->name),$rows);
            foreach ($names as $name) $check(in_array(strtolower($name),$found,true),'Database object '.$name);
        }
        // Test reads so an imported view with an invalid DEFINER fails before launch.
        foreach (['vw_sales_summary','vw_low_stock_alerts','vw_product_performance'] as $view) $db->table($view)->limit(1)->get();
        $check($db->selectOne('SELECT fn_GetProductStockStatus(0, 5) AS status')->status === 'OUT_OF_STOCK','Stock function executes');
        $check(\App\Models\Employee::where('role','admin')->where('is_active',true)->exists(), 'Active administrator exists');
        foreach (['admin@pastildavao.com'=>'admin123','staff@pastildavao.com'=>'staff123','maria@example.com'=>'password123','rafael@example.com'=>'password123','jessa@example.com'=>'password123'] as $email=>$password) {
            $account=\App\Models\Employee::where('email',$email)->first() ?? \App\Models\User::where('email',$email)->first();
            $check(!$account || !\Illuminate\Support\Facades\Hash::check($password,$account->password),'Default password rotated or account absent: '.$email);
        }
        foreach (['products'=>'image_url','categories'=>'image_url','store_settings'=>'logo_url','users'=>'profile_photo'] as $table=>$column) {
            foreach ($db->table($table)->whereNotNull($column)->get(['id',$column]) as $row) {
                $url=$row->$column;
                if (!$url) continue;
                if (preg_match('~^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?/~i',$url)) $check(false,"Local-only image URL: $table #{$row->id}");
                elseif (str_starts_with($url,'/storage/') || str_starts_with($url,'/images/')) $check(is_file(public_path(ltrim($url,'/'))),"Image exists: $table #{$row->id}");
                elseif (str_starts_with($url,'http://')) $this->warn("Check insecure external image: $table #{$row->id}");
            }
        }
    } catch (\Throwable $e) {
        report($e); $check(false,'Database check failed; inspect the private Laravel log (do not publish credentials or logs).');
    }
    $this->line('This checks prerequisites, not browser workflows or trigger behavior. Run the hosted acceptance tests before launch.');
    return $ok ? 0 : 1;
})->purpose('Check hosted configuration, migrations, database objects and local assets');
