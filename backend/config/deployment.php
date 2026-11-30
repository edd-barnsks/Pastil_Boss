<?php
return ['allow_database_demo_writes' => env('ALLOW_DATABASE_DEMO_WRITES', env('APP_ENV') === 'local')];
