<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class UnifiedLoginTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Use a dedicated in-memory database; the full project migrations use MySQL routines.
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'database.connections.sqlite.url' => null, 'cache.default' => 'array']);
        DB::purge('sqlite');
        foreach (['users', 'employees'] as $name) {
            Schema::create($name, function (Blueprint $table) use ($name) {
                $table->id();
                $table->string('name');
                $table->string('email')->unique();
                $table->string('password');
                $table->string('phone')->nullable();
                $table->string('address')->nullable();
                if ($name === 'employees') {
                    $table->string('role');
                    $table->boolean('is_active')->default(true);
                }
                $table->timestamps();
            });
        }
        (require database_path('migrations/2026_11_17_123121_create_personal_access_tokens_table.php'))->up();
    }

    public function test_all_four_roles_sign_in_without_a_role_selector(): void
    {
        foreach (['customer', 'admin', 'staff', 'driver'] as $role) {
            $email = "$role@example.test";
            $data = ['name' => $role, 'email' => $email, 'password' => Hash::make('TestOnly!98765')];
            if ($role === 'customer') {
                User::create($data);
            } else {
                Employee::create([...$data, 'role' => $role, 'is_active' => true]);
            }
            $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'TestOnly!98765'])
                ->assertOk()->assertJsonPath('user.role', $role)->assertJsonStructure(['token']);
        }
    }

    public function test_client_supplied_role_cannot_elevate_customer(): void
    {
        User::create(['name' => 'Customer', 'email' => 'customer@example.test', 'password' => Hash::make('TestOnly!98765')]);
        $this->postJson('/api/auth/login', ['email' => 'customer@example.test', 'password' => 'TestOnly!98765', 'role' => 'admin', 'login_as' => 'admin'])
            ->assertOk()->assertJsonPath('user.role', 'customer');
    }

    public function test_wrong_password_and_inactive_employee_are_rejected(): void
    {
        Employee::create(['name' => 'Driver', 'email' => 'driver@example.test', 'password' => Hash::make('TestOnly!98765'), 'role' => 'driver', 'is_active' => false]);
        User::create(['name' => 'Customer', 'email' => 'customer@example.test', 'password' => Hash::make('TestOnly!98765')]);
        $this->postJson('/api/auth/login', ['email' => 'driver@example.test', 'password' => 'TestOnly!98765'])->assertUnprocessable();
        $this->postJson('/api/auth/login', ['email' => 'customer@example.test', 'password' => 'incorrect'])->assertUnprocessable();
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_duplicate_email_across_account_tables_is_rejected(): void
    {
        $data = ['name' => 'Duplicate', 'email' => 'duplicate@example.test', 'password' => Hash::make('TestOnly!98765')];
        User::create($data);
        Employee::create([...$data, 'role' => 'admin', 'is_active' => true]);
        $this->postJson('/api/auth/login', ['email' => $data['email'], 'password' => 'TestOnly!98765'])->assertUnprocessable();
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }
}
