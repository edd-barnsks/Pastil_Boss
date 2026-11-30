<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    use HasFactory;

    public const DELIVERY_FIELDS = ['driver_id','driver_assigned_at','delivery_issue','delivery_issue_at'];
    protected $hidden = self::DELIVERY_FIELDS;

    protected $fillable = [
        'order_number',
        'channel',
        'user_id',
        'customer_name',
        'customer_phone',
        'delivery_address',
        'delivery_landmark',
        'delivery_instructions',
        'subtotal',
        'discount_amount',
        'service_fee',
        'total_amount',
        'payment_method',
        'payment_status',
        'order_status',
        'status_history',
        'estimated_delivery_at',
    ];

    protected $casts = [
        'status_history' => 'array',
        'driver_assigned_at' => 'datetime',
        'delivery_issue_at' => 'datetime',
        'estimated_delivery_at' => 'datetime',
        'subtotal' => 'float',
        'discount_amount' => 'float',
        'service_fee' => 'float',
        'total_amount' => 'float',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }
}
