<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use App\Models\Product;
class CustomerPreferencesController extends Controller {
    private function customer(Request $request): User {
        abort_unless($request->user() instanceof User,403,'Customer account required.');
        return $request->user();
    }
    public function show(Request $request) {
        $user=$this->customer($request);
        return response()->json(['addresses'=>$user->saved_addresses ?? [],'favorites'=>Product::whereIn('id',$user->favorite_products ?? [])->pluck('id')->map(fn($id)=>(int)$id)->all()]);
    }
    public function addresses(Request $request) {
        $user=$this->customer($request);
        $data=$request->validate(['addresses'=>'present|array|max:10','addresses.*.label'=>'required|string|max:50','addresses.*.address'=>'required|string|max:255','addresses.*.landmark'=>'nullable|string|max:255']);
        $user->forceFill(['saved_addresses'=>array_values($data['addresses'])])->save();
        return $this->show($request);
    }
    public function favorites(Request $request) {
        $user=$this->customer($request);
        $data=$request->validate(['favorites'=>'present|array|max:500','favorites.*'=>'integer|distinct|exists:products,id']);
        $user->forceFill(['favorite_products'=>array_map('intval',$data['favorites'])])->save();
        return $this->show($request);
    }
    public function photo(Request $request) {
        $user=$this->customer($request);
        $request->validate(['image'=>'required|image|mimes:jpg,jpeg,png,webp|max:4096']);
        $path=$request->file('image')->store('customer-avatars','public');
        abort_unless($path,500,'Unable to save profile photo.');
        $user->forceFill(['profile_photo'=>'/storage/'.$path])->save();
        return response()->json(['user'=>$user->fresh()]);
    }
    public function removePhoto(Request $request) {
        $user=$this->customer($request);
        $user->forceFill(['profile_photo'=>null])->save();
        return response()->json(['user'=>$user->fresh()]);
    }
}
