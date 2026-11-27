<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    /**
     * Report 1: Sales & Revenue Analytics Report
     */
    public function salesSummary(Request $request)
    {
        $dates = $request->validate(['from'=>'nullable|date_format:Y-m-d','to'=>'nullable|date_format:Y-m-d']);
        abort_if(!empty($dates['from']) && !empty($dates['to']) && $dates['from'] > $dates['to'],422,'End date must not be before start date.');
        $query = DB::table('orders')->where('order_status','<>','cancelled');
        if (!empty($dates['from'])) $query->whereDate('orders.created_at','>=',$dates['from']);
        if (!empty($dates['to'])) $query->whereDate('orders.created_at','<=',$dates['to']);
        $dailySummary = (clone $query)->leftJoinSub(DB::table('order_items')->selectRaw('order_id, SUM(quantity) AS units')->groupBy('order_id'),'items','orders.id','=','items.order_id')
            ->selectRaw('DATE(orders.created_at) AS sale_date, COUNT(*) AS total_orders, SUM(total_amount) AS total_revenue, AVG(total_amount) AS average_order_value, SUM(COALESCE(items.units,0)) AS total_items_sold')
            ->groupByRaw('DATE(orders.created_at)')->orderByDesc('sale_date')->when(empty($dates['from']) && empty($dates['to']),fn($q)=>$q->limit(30))->get();
        $overallMetrics = (clone $query)->selectRaw('COUNT(id) AS total_completed_orders, COALESCE(SUM(total_amount),0) AS gross_revenue, COALESCE(AVG(total_amount),0) AS overall_aov, COALESCE(SUM(discount_amount),0) AS total_discounts_granted')->first();
        $paymentBreakdown = (clone $query)->selectRaw('payment_method, COUNT(id) AS transaction_count, SUM(total_amount) AS total_volume')->groupBy('payment_method')->get();

        return response()->json([
            'report_name' => 'Sales & Revenue Analytics Report',
            'overall_metrics' => $overallMetrics,
            'daily_summary' => $dailySummary,
            'payment_breakdown' => $paymentBreakdown,
        ]);
    }

    /**
     * Report 2: Low Stock & Reorder Alert Report
     */
    public function lowStockReport()
    {
        $lowStockItems = DB::select("SELECT * FROM vw_low_stock_alerts ORDER BY units_needed DESC");

        $summary = DB::selectOne("
            SELECT 
                COUNT(*) as total_alerts,
                COALESCE(SUM(CASE WHEN stock_quantity <= 0 THEN 1 ELSE 0 END), 0) as out_of_stock_count,
                COALESCE(SUM(CASE WHEN stock_quantity > 0 AND stock_quantity <= reorder_level THEN 1 ELSE 0 END), 0) as low_stock_count,
                COALESCE(SUM(units_needed), 0) as total_units_to_order
            FROM vw_low_stock_alerts
        ");

        return response()->json([
            'report_name' => 'Low Stock & Reorder Alert Report',
            'summary' => $summary,
            'items' => $lowStockItems,
        ]);
    }

    /**
     * Report 3: Top-Selling Products & Category Performance
     */
    public function productPerformanceReport()
    {
        $products = DB::select("
            SELECT * FROM vw_product_performance 
            ORDER BY total_revenue_generated DESC, total_quantity_sold DESC
        ");

        $categoryPerformance = DB::select("
            SELECT 
                c.id as category_id,
                c.name as category_name,
                COUNT(DISTINCT p.id) as product_count,
                COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity ELSE 0 END), 0) as total_units_sold,
                COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.subtotal ELSE 0 END), 0.00) as category_revenue
            FROM categories c
            LEFT JOIN products p ON c.id = p.category_id
            LEFT JOIN order_items oi ON p.id = oi.product_id
            LEFT JOIN orders o ON oi.order_id = o.id AND o.order_status <> 'cancelled'
            GROUP BY c.id, c.name
            ORDER BY category_revenue DESC
        ");

        return response()->json([
            'report_name' => 'Top-Selling Products & Category Performance Report',
            'product_rankings' => $products,
            'category_breakdown' => $categoryPerformance,
        ]);
    }

    /**
     * Report 4 (Bonus): Customer Spending & Loyalty Report (Demonstrates fn_CalculateCustomerTotalSpent)
     */
    public function customerSpendingReport()
    {
        $customers = DB::select("
            SELECT 
                u.id,
                u.name,
                u.email,
                u.phone,
                u.created_at,
                fn_CalculateCustomerTotalSpent(u.id) as total_spent,
                (SELECT COUNT(*) FROM orders WHERE user_id = u.id) as total_orders
            FROM users u
            ORDER BY total_spent DESC
        ");

        return response()->json([
            'report_name' => 'Customer Spending & Lifetime Value Report',
            'demonstrates_udf' => 'fn_CalculateCustomerTotalSpent(u.id)',
            'customers' => $customers,
        ]);
    }
}
