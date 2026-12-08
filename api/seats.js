'use strict';
const {getTrip}=require('../lib/roadbus');
module.exports=async function(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='GET')return res.status(405).json({error:'method_not_allowed'});const {id,...j}=req.query||{};if(typeof id!=='string'||id.length>50)return res.status(400).json({error:'invalid_trip'});try{const data=await getTrip(id,j);return data?res.status(200).json(data):res.status(404).json({error:'trip_unavailable'});}catch{return res.status(502).json({error:'schedule_service_unavailable'});}};
