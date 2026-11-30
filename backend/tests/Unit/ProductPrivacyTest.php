<?php
namespace Tests\Unit;
use App\Models\Product;
use Tests\TestCase;
class ProductPrivacyTest extends TestCase {
    public function test_catalog_cost_is_hidden_by_default_and_can_be_exposed_by_admin_controller(): void {
        $product = new Product(['name'=>'Test product','price'=>100,'cost_price'=>40,'supplier_id'=>7]);
        $this->assertArrayNotHasKey('cost_price',$product->toArray());
        $this->assertArrayNotHasKey('supplier_id',$product->toArray());
        $product->makeVisible(['cost_price','supplier_id']);
        $this->assertSame(40.0,$product->toArray()['cost_price']);
        $this->assertSame(7,$product->toArray()['supplier_id']);
    }
}
