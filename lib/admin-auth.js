'use strict';
const crypto=require('node:crypto');
const COOKIE='roadbus_admin';
function ready(){return Boolean(process.env.ROADBUS_ADMIN_USER&&process.env.ROADBUS_ADMIN_PASSWORD_HASH&&process.env.ROADBUS_SESSION_SECRET&&process.env.ROADBUS_SESSION_SECRET.length>=32);}
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);}
function sign(v){return crypto.createHmac('sha256',process.env.ROADBUS_SESSION_SECRET).update(v).digest('base64url');}
function verifyCredentials(user,password){if(!ready()||typeof user!=='string'||typeof password!=='string'||user.length>100||password.length>256)return false;const [salt,hash]=process.env.ROADBUS_ADMIN_PASSWORD_HASH.split(':');if(!salt||!hash)return false;const actual=crypto.scryptSync(password,salt,64).toString('hex');return equal(actual,hash)&&equal(user,process.env.ROADBUS_ADMIN_USER);}
function createSession(account=null){const token=Buffer.from(JSON.stringify({u:account?.username||process.env.ROADBUS_ADMIN_USER,id:account?.id||null,v:account?.version||0,exp:Date.now()+8*3600000,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');return token+'.'+sign(token);}
function readSession(req){if(!ready())return null;try{const c=String(req.headers?.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));if(!c)return null;const [p,sig]=c.slice(COOKIE.length+1).split('.');if(!p||!sig||!equal(sig,sign(p)))return null;const d=JSON.parse(Buffer.from(p,'base64url'));return d.exp>Date.now()?d:null;}catch{return null;}}
function authenticated(req){const d=readSession(req);return Boolean(d&&!d.id&&d.u===process.env.ROADBUS_ADMIN_USER);}
function makePasswordHash(password){const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(password,salt,64).toString('hex');}
function verifyHash(password,stored){if(typeof password!=='string'||password.length>256||typeof stored!=='string')return false;try{const [salt,hash]=stored.split(':');return equal(crypto.scryptSync(password,salt,64).toString('hex'),hash);}catch{return false;}}
function cookie(token,age=28800){return COOKIE+'='+token+'; Path=/api/admin; HttpOnly; SameSite=Strict; '+(process.env.NODE_ENV==='development'?'':'Secure; ')+'Max-Age='+age;}
module.exports={ready,verifyCredentials,createSession,authenticated,readSession,makePasswordHash,verifyHash,cookie};
