'use strict';
const {db,uuid,validateService,CITIES,seatIds}=require('./roadbus');

const roles=['operations','operator','booking','finance','fleet','crew','support'];
const specs={
 operators:{fields:{contact:'text',phone:'text',email:'text',commission:'percent',address:'text'}},
 fleet:{scope:true,fields:{registration:'text',bus_type:'text',seat_count:'int',left_seats:'int',right_seats:'int',facilities:'text',permit_expiry:'date',insurance_expiry:'date',status:'text'}},
 routes:{scope:true,fields:{origin:'city',destination:'city',stops:'text',distance_km:'number',duration_minutes:'int',fare_lkr:'money'}},
 stops:{scope:true,fields:{city:'city',address:'text',latitude:'lat',longitude:'lon',boarding:'bool',dropping:'bool'}},
 crew:{scope:true,fields:{position:'text',phone:'text',licence:'text',licence_expiry:'date',status:'text'}},
 maintenance:{scope:true,fields:{vehicle:'text',due_date:'date',completed_date:'date',cost_lkr:'money',status:'text',notes:'text'}},
 promotions:{fields:{code:'text',discount_percent:'percent',start_date:'date',end_date:'date',notes:'text',status:'text'}},
 support:{fields:{reference:'text',contact:'text',category:'text',priority:'text',status:'text',notes:'text'}},
 notifications:{fields:{channel:'text',audience:'text',message:'text',status:'text'}},
 tracking:{scope:true,fields:{trip:'text',latitude:'lat',longitude:'lon',status:'text',observed_at:'text',notes:'text'}},
 settings:{fields:{value:'text',category:'text',notes:'text'}},
 settlements:{scope:true,fields:{period_start:'date',period_end:'date',gross_lkr:'money',commission_lkr:'money',net_lkr:'money',reference:'text',status:'text'}}
};
const pagePerm={
 superadmin:'*',operations:['overview','operators','fleet','routes','stops','crew','maintenance','services','bookings','passengers','seats','boarding','tracking','reports','support','notifications','promotions'],
 operator:['overview','operators','fleet','routes','stops','crew','maintenance','services','bookings','passengers','seats','boarding','tracking','ledger','settlements','reports'],
 booking:['overview','services','bookings','passengers','seats','boarding'],
 finance:['overview','ledger','settlements','bookings','reports'],
 fleet:['overview','fleet','maintenance','crew','services','routes','stops','tracking'],
 crew:['overview','services','boarding'],
 support:['overview','bookings','passengers','support','notifications']
};
const writePerm={
 superadmin:'*',operations:['operators','fleet','routes','stops','crew','maintenance','services','bookings','seats','boarding','tracking','support','notifications','promotions'],
 operator:['fleet','routes','stops','crew','maintenance','services','bookings','seats','boarding','tracking'],
 booking:['bookings','seats','boarding'],
 finance:['ledger','settlements'],
 fleet:['fleet','maintenance','crew','tracking'],
 crew:['boarding','tracking'],
 support:['support','notifications']
};
const can=(p,module,write=false)=>{const a=(write?writePerm:pagePerm)[p.role];return a==='*'||Array.isArray(a)&&a.includes(module);};
const modules=p=>pagePerm[p.role]==='*'?['overview','operators','fleet','routes','stops','crew','maintenance','services','bookings','passengers','seats','boarding','ledger','settlements','tracking','promotions','support','notifications','reports','staff','audit','settings']:pagePerm[p.role]||[];
let pool;
const managementConfigured=()=>Boolean(process.env.ROADBUS_MANAGEMENT_DATABASE_URL);
async function mgmt(action,args={},p){
 if(!managementConfigured())throw Object.assign(Error('Management connection not configured'),{code:'NOT_CONFIGURED'});
 if(!pool){const {Pool}=require('pg');pool=new Pool({connectionString:process.env.ROADBUS_MANAGEMENT_DATABASE_URL,ssl:{rejectUnauthorized:true,ca:require('node:fs').readFileSync(require('node:path').join(__dirname,'supabase-ca.crt'),'utf8')},max:2,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,statement_timeout:10000});pool.on('error',()=>{});}
 const params={...args,...(p?{actor:p.username,role:p.role,scope_operator:p.role==='operator'?p.operator_id:null,scope_crew:p.role==='crew'?p.crew_id:null}:{})};
 const r=await pool.query('select roadbus_private.management_gateway($1::text,$2::jsonb) as result',[action,JSON.stringify(params)]);return r.rows[0].result;
}
let checkAt=0,checkResult=false,checking;
async function managementAvailable(){if(!managementConfigured())return false;if(Date.now()-checkAt<30000)return checkResult;if(checking)return checking;checking=(async()=>{try{await mgmt('overview',{role:'superadmin'});checkResult=true;}catch{checkResult=false;}finally{checkAt=Date.now();checking=null;}return checkResult;})();return checking;}
function str(v,n=500){return typeof v==='string'&&v.trim().length<=n?v.trim():null}
function cast(v,t){if(v===undefined||v===null||v==='')return undefined;if(t==='text'){const x=str(v,2000);if(x===null)throw Error('Invalid text');return x;}if(t==='bool'){if(typeof v!=='boolean')throw Error('Invalid boolean');return v;}if(t==='city'){if(!CITIES.includes(v))throw Error('Invalid city');return v;}if(t==='date'){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('Invalid date');return v;}const n=Number(v);const bounds={percent:[0,100],int:[0,100000],number:[0,1000000],money:[0,1000000000],lat:[-90,90],lon:[-180,180]}[t];if(!bounds||!Number.isFinite(n)||n<bounds[0]||n>bounds[1]||(t==='int'&&!Number.isInteger(n)))throw Error('Invalid number');return n;}
function cleanRecord(b,p){if(!b||!specs[b.kind]||!str(b.name,160)||b.id&&!uuid(b.id))throw Error('Invalid record');const spec=specs[b.kind],d={};for(const [k,t] of Object.entries(spec.fields)){const v=cast(b.data?.[k],t);if(v!==undefined)d[k]=v;}let op=b.operator_id||null;if(op&&!uuid(op))throw Error('Invalid operator');if(p.role==='operator')op=p.operator_id;if(b.kind==='fleet'){if(!d.registration||!d.bus_type||!Number.isInteger(d.seat_count)||d.seat_count<1||d.seat_count>80||![1,2,3].includes(d.left_seats)||![1,2,3].includes(d.right_seats)||d.left_seats+d.right_seats>5)throw Error('Invalid fleet layout');}if(b.kind==='routes'&&(!d.origin||!d.destination||d.origin===d.destination))throw Error('Invalid route');if(b.kind==='promotions'&&d.start_date&&d.end_date&&d.end_date<d.start_date)throw Error('Invalid date range');if(b.kind==='settlements'&&(!op||d.period_end<d.period_start||d.commission_lkr>d.gross_lkr||Math.abs((d.gross_lkr||0)-(d.commission_lkr||0)-(d.net_lkr||0))>0.01))throw Error('Invalid settlement');return {id:b.id||null,kind:b.kind,name:str(b.name,160),operator_id:op,data:d,active:b.active!==false};}
function cleanStaff(b){if(!b||b.id&&!uuid(b.id)||!roles.includes(b.role)||typeof b.username!=='string'||!/^[a-zA-Z0-9_.-]{3,60}$/.test(b.username)||b.username.toLowerCase()===String(process.env.ROADBUS_ADMIN_USER).toLowerCase()||!str(b.display_name,160))throw Error('Invalid staff');if(b.role==='operator'&&!uuid(b.operator_id)||b.role==='crew'&&!uuid(b.crew_id))throw Error('Assignment required');if((!b.id||b.password)&&(typeof b.password!=='string'||b.password.length<12||Buffer.byteLength(b.password,'utf8')>72))throw Error('Password must have at least 12 characters');const d={username:b.username.toLowerCase(),display_name:str(b.display_name,160),role:b.role,operator_id:b.role==='operator'?b.operator_id:null,crew_id:b.role==='crew'?b.crew_id:null,active:b.active!==false};if(b.password)d.password=b.password;return {id:b.id||null,data:d};}
function cleanService(b,p){const s=validateService(b);if(!s||b.id&&!uuid(b.id))throw Error('Invalid service');const links={};for(const f of ['operator_id','fleet_id','route_id','driver_id','conductor_id']){const v=b.links?.[f]||null;if(v&&!uuid(v))throw Error('Invalid assignment');links[f]=v;}if(p.role==='operator')links.operator_id=p.operator_id;return {id:b.id||null,service:s,links};}
module.exports={roles,specs,can,modules,managementConfigured,managementAvailable,mgmt,cleanRecord,cleanStaff,cleanService};
