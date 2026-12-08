'use strict';
const crypto=require('node:crypto');
const COOKIE='roadbus_admin';
function ready(){return Boolean(process.env.ROADBUS_ADMIN_USER&&process.env.ROADBUS_ADMIN_PASSWORD_HASH&&process.env.ROADBUS_SESSION_SECRET&&process.env.ROADBUS_SESSION_SECRET.length>=32);}
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);}
function sign(v){return crypto.createHmac('sha256',process.env.ROADBUS_SESSION_SECRET).update(v).digest('base64url');}
function verifyCredentials(user,password){if(!ready()||typeof user!=='string'||typeof password!=='string'||user.length>100||password.length>256)return false;const [salt,hash]=process.env.ROADBUS_ADMIN_PASSWORD_HASH.split(':');if(!salt||!hash)return false;const actual=crypto.scryptSync(password,salt,64).toString('hex');return equal(actual,hash)&&equal(user,process.env.ROADBUS_ADMIN_USER);}
function createSession(){const token=Buffer.from(JSON.stringify({u:process.env.ROADBUS_ADMIN_USER,exp:Date.now()+8*3600000,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');return token+'.'+sign(token);}
function authenticated(req){if(!ready())return false;try{const cookie=String(req.headers?.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));if(!cookie)return false;const [payload,sig]=cookie.slice(COOKIE.length+1).split('.');if(!payload||!sig||!equal(sig,sign(payload)))return false;const data=JSON.parse(Buffer.from(payload,'base64url'));return data.u===process.env.ROADBUS_ADMIN_USER&&data.exp>Date.now();}catch{return false}}
function cookie(token,age=28800){return COOKIE+'='+token+'; Path=/api/admin; HttpOnly; SameSite=Strict; '+(process.env.NODE_ENV==='development'?'':'Secure; ')+'Max-Age='+age;}
module.exports={ready,verifyCredentials,createSession,authenticated,cookie};
