'use strict';
const CITIES=['Colombo','Jaffna','Kandy','Galle','Matara','Trincomalee','Batticaloa','Anuradhapura','Vavuniya','Kurunegala','Negombo','Badulla','Mannar','Hambantota','Nuwara Eliya','Ratnapura','Kilinochchi','Dambulla','Polonnaruwa','Ampara'];
const CITY_SET=new Set(CITIES);
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const journeyValid=({origin,destination,date})=>CITY_SET.has(origin)&&CITY_SET.has(destination)&&origin!==destination&&validDate(date)&&date>=today();
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
function seatIds(count,left,right){const width=left+right;return Array.from({length:count},(_,i)=>String.fromCharCode(65+i%width)+(Math.floor(i/width)+1));}
function demoTrips(j){return [{id:'demo-32',operator_name:'RoadBus demo coach',bus_name:'Luxury AC coach',bus_type:'Luxury AC',departure_time:'20:00',arrival_time:'04:30',fare_lkr:2500,seat_count:32,left_seats:2,right_seats:2},{id:'demo-45',operator_name:'RoadBus demo express',bus_name:'Express coach',bus_type:'Semi luxury',departure_time:'07:00',arrival_time:'12:30',fare_lkr:1800,seat_count:45,left_seats:3,right_seats:2}].map(t=>({...t,origin:j.origin,destination:j.destination,journey_date:j.date,demo:true,available_seats:t.seat_count-3}));}
function demoOccupied(t){return ['D3','B5','A7'].filter(id=>seatIds(t.seat_count,t.left_seats,t.right_seats).includes(id));}
function configured(){return Boolean(process.env.SUPABASE_URL&&process.env.SUPABASE_PUBLISHABLE_KEY&&process.env.ROADBUS_DB_TOKEN);}
async function db(action,params={},rpc="roadbus_gateway"){
 if(!configured())throw Object.assign(new Error('Database not connected'),{status:503});
 const url=new URL('/rest/v1/rpc/'+rpc,process.env.SUPABASE_URL);
 if(url.protocol!=='https:')throw new Error('Invalid URL');
 const key=process.env.SUPABASE_PUBLISHABLE_KEY;
 const headers={apikey:key,Accept:'application/json','Content-Type':'application/json'};
 if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
 const r=await fetch(url,{method:'POST',headers,body:JSON.stringify({p_token:process.env.ROADBUS_DB_TOKEN,p_action:action,p_params:params}),signal:AbortSignal.timeout(8000)});
 let data=null;try{data=await r.json()}catch{}
 if(!r.ok)throw Object.assign(new Error('Database request failed'),{status:r.status,code:data?.code});
 return data;
}
async function demoAllowed(){if(!configured())return true;return !await db('has_live');}
async function publicTrips(j){if(await demoAllowed())return {demo:true,trips:demoTrips(j)};const trips=await db('search',j);return {demo:false,trips};}
async function getTrip(id,j){if(id.startsWith('demo-')){if(!journeyValid(j)||!await demoAllowed())return null;const trip=demoTrips(j).find(t=>t.id===id);return trip?{trip,occupied:demoOccupied(trip)}:null;}if(!uuid(id)||!configured())return null;return db('trip',{id});}
function validateService(s){if(!s||!journeyValid({origin:s.origin,destination:s.destination,date:s.journey_date}))return null;const clean={};for(const k of ['bus_name','operator_name','bus_type']){if(typeof s[k]!=='string'||!s[k].trim()||s[k].length>100)return null;clean[k]=s[k].trim();}for(const k of ['departure_time','arrival_time']){if(typeof s[k]!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s[k]))return null;clean[k]=s[k];}for(const k of ['seat_count','left_seats','right_seats','fare_lkr']){clean[k]=Number(s[k]);if(!Number.isFinite(clean[k]))return null;}if(!Number.isInteger(clean.seat_count)||clean.seat_count<1||clean.seat_count>80||![1,2,3].includes(clean.left_seats)||![1,2,3].includes(clean.right_seats)||clean.left_seats+clean.right_seats>5||clean.fare_lkr<0||clean.fare_lkr>100000)return null;if(!['draft','published','cancelled'].includes(s.status))return null;return {...clean,origin:s.origin,destination:s.destination,journey_date:s.journey_date,status:s.status,fare_lkr:Math.round(clean.fare_lkr*100)/100};}
function jsonBody(req){if(typeof req.body==='string'){try{return JSON.parse(req.body)}catch{return null}}return req.body&&typeof req.body==='object'?req.body:null;}
function sameOrigin(req){const origin=req.headers?.origin;const host=req.headers?.host;if(!origin||!host)return false;try{return new URL(origin).host===host&&new URL(origin).protocol===(process.env.NODE_ENV==='development'?'http:':'https:')}catch{return false}}
module.exports={CITIES,today,journeyValid,uuid,seatIds,demoTrips,demoOccupied,configured,db,demoAllowed,publicTrips,getTrip,validateService,jsonBody,sameOrigin};
