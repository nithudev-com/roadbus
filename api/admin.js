'use strict';
const {ready,verifyCredentials,createSession,readSession,cookie}=require('../lib/admin-auth');
const {configured,db,uuid,jsonBody,sameOrigin,validateService}=require('../lib/roadbus');
const {specs,can,modules,managementConfigured,managementAvailable,mgmt,cleanRecord,cleanStaff,cleanService}=require('../lib/management');
const failures=new Map();
async function principal(req){const s=readSession(req);if(!s)return null;if(!s.id)return s.u===process.env.ROADBUS_ADMIN_USER?{username:s.u,display_name:'Super Admin',role:'superadmin'}:null;if(!uuid(s.id))return null;const a=await mgmt('staff_self',{id:s.id});return a&&a.username===s.u&&a.version===s.v?a:null;}
const expose=async p=>({authenticated:true,database:configured(),management:p.id?true:await managementAvailable(),user:{username:p.username,display_name:p.display_name,role:p.role,operator_id:p.operator_id||null},modules:modules(p),writable:modules(p).filter(m=>can(p,m,true))});
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');const action=req.query?.action||'session';const post=req.method==='POST';
 if(post&&!sameOrigin(req))return res.status(403).json({error:'forbidden'});
 const b=jsonBody(req)||{};
 if(action==='login'){
  if(!post)return res.status(405).json({error:'method_not_allowed'});if(!ready())return res.status(503).json({error:'admin_not_configured'});
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(),now=Date.now(),attempt=failures.get(ip);if(attempt&&now<attempt.until&&attempt.count>=5)return res.status(429).json({error:'try_later'});
  if(failures.size>1000)for(const [k,v] of failures)if(now>v.until)failures.delete(k);
  let p=null;
  if(verifyCredentials(b.username,b.password))p={username:process.env.ROADBUS_ADMIN_USER,display_name:'Super Admin',role:'superadmin'};
  else if(managementConfigured()&&typeof b.username==='string'&&b.username.length<=60&&typeof b.password==='string'&&b.password.length<=256){try{const a=await mgmt('staff_login',{username:b.username.toLowerCase(),password:b.password});if(a)p=a;}catch{return res.status(503).json({error:'login_unavailable'});}}
  if(!p){failures.set(ip,{count:attempt&&now<attempt.until?attempt.count+1:1,until:attempt&&now<attempt.until?attempt.until:now+600000});return res.status(401).json({error:'invalid_credentials'});}
  failures.delete(ip);res.setHeader('Set-Cookie',cookie(createSession(p.id?p:null)));return res.status(200).json(await expose(p));
 }
 let p;try{p=await principal(req);}catch{return res.status(503).json({error:'login_unavailable'});}if(!p)return res.status(401).json({error:'unauthorized'});
 if(action==='logout'&&post){res.setHeader('Set-Cookie',cookie('',0));return res.status(200).json({ok:true});}
 if(action==='session'&&req.method==='GET')return res.status(200).json(await expose(p));
 if(!configured())return res.status(503).json({error:'database_not_connected'});
 const get= req.method==='GET';const deny=()=>res.status(403).json({error:'forbidden'}),invalid=()=>res.status(400).json({error:'invalid_details'});
 try{
  if(!await managementAvailable()){
   if(p.role!=='superadmin')return deny();
   if(action==='services'&&get)return res.status(200).json({services:await db('services')});
   if(action==='bookings'&&get)return res.status(200).json({bookings:await db('bookings')});
   if(action==='save'&&post){const s=validateService(b);if(!s||b.id&&!uuid(b.id))return invalid();return res.status(200).json({service:await db('save_service',{id:b.id||null,service:s})});}
   if(action==='booking_status'&&post){if(!uuid(b.id)||!['confirmed','cancelled'].includes(b.status))return invalid();return res.status(200).json(await db('booking_status',{id:b.id,status:b.status}));}
   if(action==='seat_map'&&get){if(!uuid(req.query?.id))return invalid();const trip=await db('trip',{id:req.query.id});if(trip)return res.status(200).json({service:trip.trip,occupied:trip.occupied,blocked:[]});const ss=await db('services');const s=ss.find(t=>t.id===req.query.id);return s?res.status(200).json({service:s,occupied:[],blocked:[]}):res.status(404).json({error:'not_found'});}
   if(action==='counter_booking'&&post){if(!uuid(b.id)||!uuid(b.request_id)||!Array.isArray(b.seats)||b.seats.length<1||b.seats.length>8||new Set(b.seats).size!==b.seats.length||b.seats.some(s=>typeof s!=='string'||!/^[A-E][1-9]\d?$/.test(s))||typeof b.name!=='string'||b.name.trim().length<2||b.name.length>100||typeof b.phone!=='string'||!/^\+?[0-9 ()-]{9,20}$/.test(b.phone))return invalid();return res.status(201).json(await db('reserve',{service_id:b.id,seats:b.seats,name:b.name.trim(),phone:b.phone.trim(),request_id:b.request_id}));}
   return res.status(503).json({error:'management_connection_required'});
  }
  if(action==='overview'&&get)return can(p,'overview')?res.status(200).json(await mgmt('overview',{},p)):deny();
  if(action==='records'&&get){const kind=req.query?.kind;if(!specs[kind]||!can(p,kind))return deny();return res.status(200).json({records:await mgmt('records',{kind},p)});}
  if(action==='record_save'&&post){if(!specs[b.kind]||!can(p,b.kind,true))return deny();let d;try{d=cleanRecord(b,p)}catch{return invalid();}return res.status(200).json(await mgmt('record_save',d,p));}
  if(action==='staff'&&get)return can(p,'staff')?res.status(200).json({staff:await mgmt('staff_list',{},p)}):deny();
  if(action==='staff_save'&&post){if(!can(p,'staff',true))return deny();let d;try{d=cleanStaff(b)}catch{return invalid();}return res.status(200).json(await mgmt('staff_save',d,p));}
  if(action==='services'&&get)return can(p,'services')||can(p,'boarding')||can(p,'seats')?res.status(200).json({services:await mgmt('services',{},p)}):deny();
  if(action==='save'&&post){if(!can(p,'services',true))return deny();let d;try{d=cleanService(b,p)}catch{return invalid();}return res.status(200).json({service:await mgmt('save_service',d,p)});}
  if(action==='bookings'&&get)return can(p,'bookings')||can(p,'boarding')||can(p,'ledger')?res.status(200).json({bookings:await mgmt('bookings',{},p)}):deny();
  if(action==='booking_status'&&post){if(!can(p,'bookings',true))return deny();if(!uuid(b.id)||!['confirmed','cancelled'].includes(b.status))return invalid();return res.status(200).json(await mgmt('booking_status',b,p));}
  if(action==='seat_map'&&get){if(!can(p,'seats')||!uuid(req.query?.id))return deny();const d=await mgmt('seat_map',{id:req.query.id},p);return d?res.status(200).json(d):res.status(404).json({error:'not_found'});}
  if(action==='seat_block'&&post){if(!can(p,'seats',true))return deny();if(!uuid(b.id)||typeof b.seat!=='string'||!/^[A-E][1-9]\d?$/.test(b.seat)||typeof b.block!=='boolean'||String(b.reason||'').length>200)return invalid();return res.status(200).json(await mgmt('seat_block',{id:b.id,seat:b.seat,block:b.block,reason:String(b.reason||'')},p));}
  if(action==='counter_booking'&&post){if(!can(p,'bookings',true))return deny();if(!uuid(b.id)||!uuid(b.request_id)||!Array.isArray(b.seats)||b.seats.length<1||b.seats.length>8||new Set(b.seats).size!==b.seats.length||b.seats.some(s=>typeof s!=='string'||!/^[A-E][1-9]\d?$/.test(s))||typeof b.name!=='string'||b.name.trim().length<2||b.name.length>100||typeof b.phone!=='string'||!/^\+?[0-9 ()-]{9,20}$/.test(b.phone))return invalid();return res.status(201).json(await mgmt('counter_booking',{id:b.id,request_id:b.request_id,seats:b.seats,name:b.name.trim(),phone:b.phone.trim()},p));}
  if(action==='boarding'&&post){if(!can(p,'boarding',true))return deny();if(!uuid(b.id)||!['checked_in','no_show'].includes(b.status))return invalid();return res.status(200).json(await mgmt('boarding',b,p));}
  if(action==='trip_status'&&post){if(!can(p,'tracking',true)&&!can(p,'services',true))return deny();if(!uuid(b.id)||!['scheduled','boarding','departed','delayed','completed','cancelled'].includes(b.status)||!Number.isInteger(b.delay_minutes)||b.delay_minutes<0||b.delay_minutes>1440)return invalid();return res.status(200).json(await mgmt('trip_status',b,p));}
  if(action==='ledger'&&get)return can(p,'ledger')?res.status(200).json({ledger:await mgmt('ledger',{},p)}):deny();
  if(action==='ledger_post'&&post){if(!can(p,'ledger',true))return deny();const amount=Number(b.amount);if(!uuid(b.booking_id)||!['payment','refund'].includes(b.kind)||!['cash','bank_transfer','external_card','other'].includes(b.method)||!Number.isFinite(amount)||amount<=0||amount>1000000||typeof b.reference!=='string'||!b.reference.trim()||b.reference.length>160||String(b.notes||'').length>500)return invalid();return res.status(200).json(await mgmt('ledger_post',{...b,amount:Math.round(amount*100)/100},p));}
  if(action==='audit'&&get)return can(p,'audit')?res.status(200).json({audit:await mgmt('audit',{},p)}):deny();
  return res.status(404).json({error:'not_found'});
 }catch(e){return res.status(e.code==='42501'?403:e.code==='P0001'||e.code==='23505'?409:502).json({error:e.code==='42501'?'forbidden':e.code==='P0001'||e.code==='23505'?'conflict':'database_error'});}
};
