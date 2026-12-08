'use strict';
const CITIES=new Set(['Colombo','Jaffna','Kandy','Galle','Matara','Trincomalee','Batticaloa','Anuradhapura','Vavuniya','Kurunegala','Negombo','Badulla','Mannar','Hambantota','Nuwara Eliya','Ratnapura','Kilinochchi','Dambulla','Polonnaruwa','Ampara']);
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'method_not_allowed'});}
 const {origin,destination,date}=req.query||{};
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(!CITIES.has(origin)||!CITIES.has(destination)||origin===destination||!validDate(date)||date<today)return res.status(400).json({error:'invalid_journey'});
 const base=process.env.SUPABASE_URL;const key=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;
 if(!base||!key)return res.status(503).json({error:'schedules_not_connected'});
 try{
  const url=new URL('/rest/v1/roadbus_public_trips',base);
  if(url.protocol!=='https:')throw new Error('Invalid database URL');
  const q=url.searchParams;q.set('select','id,operator_name,bus_type,departure_time,arrival_time,available_seats,fare_lkr');q.set('origin','eq.'+origin);q.set('destination','eq.'+destination);q.set('journey_date','eq.'+date);q.set('order','departure_time.asc');q.set('limit','100');
  const headers={apikey:key,Accept:'application/json'};if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
  const upstream=await fetch(url,{headers,signal:AbortSignal.timeout(6000)});
  if(!upstream.ok)return res.status(502).json({error:'schedule_service_unavailable'});
  const rows=await upstream.json();
  if(!Array.isArray(rows))throw new Error('Invalid schedule response');
  const trips=rows.filter(t=>typeof t.operator_name==='string'&&typeof t.bus_type==='string'&&typeof t.departure_time==='string'&&typeof t.arrival_time==='string'&&Number.isFinite(Number(t.fare_lkr))&&Number(t.fare_lkr)>=0&&Number.isInteger(t.available_seats)&&t.available_seats>=0).map(({id,operator_name,bus_type,departure_time,arrival_time,available_seats,fare_lkr})=>({id,operator_name,bus_type,departure_time,arrival_time,available_seats,fare_lkr}));
  return res.status(200).json({trips});
 }catch{return res.status(502).json({error:'schedule_service_unavailable'});}
};
