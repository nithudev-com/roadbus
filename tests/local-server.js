'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');const handler=require('../api/search');
const root=path.resolve(__dirname,'../public'),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp'};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/search'){req.query=Object.fromEntries(url.searchParams);res.status=function(s){this.statusCode=s;return this};res.json=function(o){this.setHeader('Content-Type','application/json');this.end(JSON.stringify(o));return this};return handler(req,res);}
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(404);return res.end();}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data);});
}).listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('RoadBus ready'));
