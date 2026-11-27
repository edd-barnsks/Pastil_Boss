<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class StoreSettingsController extends Controller {
    public function show() { return response()->json(DB::table('store_settings')->where('id',1)->first()); }
    public function update(Request $request) {
        $data = $request->validate(['name'=>'required|string|max:150','logo_url'=>'nullable|string|max:255','phone'=>'nullable|string|max:100','email'=>'nullable|email|max:150','address'=>'required|string|max:255','hours'=>'nullable|string|max:255']);
        DB::table('store_settings')->where('id',1)->update($data);
        return $this->show();
    }
    public function upload(Request $request) {
        $request->validate(['image'=>'required|image|mimes:jpg,jpeg,png,webp|max:4096']);
        $path = $request->file('image')->store('store-images','public');
        abort_unless($path,500,'Unable to store image.');
        return response()->json(['image_url'=>'/storage/'.$path],201);
    }
}
