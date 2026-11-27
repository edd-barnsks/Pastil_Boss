import React,{useState} from 'react';
import {settingsApi} from '../../services/api';
import ImageUpload from './ImageUpload';
export default function StoreSettings({settings,onUpdated,showToast}){
 const [form,setForm]=useState({...settings,address:settings.address||'Davao City, Philippines'}),[saving,setSaving]=useState(false),[uploading,setUploading]=useState(false),[error,setError]=useState('');
 const save=async e=>{e.preventDefault();setSaving(true);setError('');try{const result=await settingsApi.save(form);onUpdated(result);setForm(result);showToast('Store settings saved','success')}catch(e){setError(e.message)}finally{setSaving(false)}};
 return <form onSubmit={save} className="ui-panel space-y-5 max-w-2xl"><h2 className="text-xl font-black">Store settings</h2><p className="text-sm text-stone-500">Manage branding and contact information shown on the storefront.</p>{[['name','Business name'],['phone','Phone number'],['email','Email'],['address','Store address'],['hours','Business hours'],['logo_url','Logo URL (optional)']].map(([key,label])=><label className="block text-sm font-bold" key={key}>{label}<input className="ui-input mt-1" type={key==='email'?'email':'text'} required={['name','address'].includes(key)} value={form[key]||''} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/></label>)}<ImageUpload value={form.logo_url} onChange={v=>setForm(f=>({...f,logo_url:v}))} onBusy={setUploading}/>{error&&<p className="text-red-700">{error}</p>}<button disabled={saving||uploading} className="ui-button">{saving?'Saving…':'Save settings'}</button></form>;
}
