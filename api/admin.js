'use strict';
const {ready,verifyCredentials,createSession,authenticated,cookie}=require('../lib/admin-auth');
const {configured,db,validateService,uuid,jsonBody,sameOrigin}=require('../lib/roadbus');
const failures=new Map(); // best-effort per-instance throttle; use platform rate limits before production traffic
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');const action=req.query?.action||'session';
 if(req.method==='POST'&&!sameOrigin(req))return res.status(403).json({error:'forbidden'});
 if(action==='login'){
  if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
  if(!ready())return res.status(503).json({error:'admin_not_configured'});
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();const now=Date.now();
  if(failures.size>1000)for(const [k,v] of failures)if(now>v.until)failures.delete(k);
  const attempt=failures.get(ip);if(attempt&&now<attempt.until&&attempt.count>=5)return res.status(429).json({error:'try_later'});
  const b=jsonBody(req);if(!b||!verifyCredentials(b.username,b.password)){failures.set(ip,{count:attempt&&now<attempt.until?attempt.count+1:1,until:attempt&&now<attempt.until?attempt.until:now+600000});return res.status(401).json({error:'invalid_credentials'});}
  failures.delete(ip);res.setHeader('Set-Cookie',cookie(createSession()));return res.status(200).json({authenticated:true,database:configured()});
 }
 if(!authenticated(req))return res.status(401).json({error:'unauthorized'});
 if(action==='logout'&&req.method==='POST'){res.setHeader('Set-Cookie',cookie('',0));return res.status(200).json({ok:true});}
 if(action==='session'&&req.method==='GET')return res.status(200).json({authenticated:true,database:configured()});
 if(!configured())return res.status(503).json({error:'database_not_connected'});
 try{
  if(action==='services'&&req.method==='GET')return res.status(200).json({services:await db('services')});
  if(action==='save'&&req.method==='POST'){const b=jsonBody(req);const s=validateService(b);if(!s||b.id&&!uuid(b.id))return res.status(400).json({error:'invalid_service'});const result=await db('save_service',{id:b.id||null,service:s});return res.status(200).json({service:result});}
  if(action==='bookings'&&req.method==='GET')return res.status(200).json({bookings:await db('bookings')});
  if(action==='booking_status'&&req.method==='POST'){const b=jsonBody(req);if(!b||!uuid(b.id)||!['confirmed','cancelled'].includes(b.status))return res.status(400).json({error:'invalid_status'});await db('booking_status',{id:b.id,status:b.status});return res.status(200).json({ok:true});}
  return res.status(404).json({error:'not_found'});
 }catch(e){return res.status(e.code==='P0001'?409:502).json({error:e.code==='P0001'?'conflict':'database_error'});}
};
