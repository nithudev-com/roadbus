'use strict';
const {journeyValid,publicTrips}=require('../lib/roadbus');
module.exports=async function(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'method_not_allowed'});}const j=req.query||{};if(!journeyValid(j))return res.status(400).json({error:'invalid_journey'});try{return res.status(200).json(await publicTrips(j));}catch{return res.status(502).json({error:'schedule_service_unavailable'});}};
