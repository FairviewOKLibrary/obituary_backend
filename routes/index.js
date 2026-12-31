'use strict';
const express=require('express');
const bodyParser=require('body-parser');
const crypto=require('node:crypto');
const {Op}=require('sequelize');
const models=require('../models');
const {parseSearch}=require('../libs/search');
const {ensureReady,syncFeeds}=require('../libs/store');
const {sanitized,fromExcel,publicRecord,whereSearch,identityKey,importRecords,exportRow}=require('../libs/recordsService');
const {readXlsx,writeXlsx}=require('../libs/xlsx');
const router=express.Router(),Record=models.ObituaryRecord;
const EXPORT_FIELDS=['id','funeral_home','funeral_home_city','funeral_home_state','first_name','middle_name','last_name','birth_date','death_date','published_date','obituary_text','obituary_url','person','maiden_name','location','thumbnail','submitter','source_type','active','record_key'];
const fail=(res,status,message)=>res.status(status).json({message});
const guarded=handler=>async(req,res,next)=>{try{await ensureReady();return await handler(req,res);}catch(e){next(e);}};
router.get('/',(_req,res)=>res.json({status:'ok',service:'Fairview City Library Obituary API'}));
router.get('/health',(_req,res)=>res.json({status:'ok'}));
router.get('/obituary/search',guarded(async(req,res)=>{
 const {filters,source,limit,offset}=parseSearch(req.query);const where=whereSearch(filters,source);const [total,rows]=await Promise.all([Record.count({where}),Record.findAll({where,order:[['death_sort','DESC'],['id','DESC']],offset,limit,raw:true})]);res.set('Cache-Control','no-store');res.json({total,count:rows.length,limit,offset,results:rows.map(publicRecord),warnings:[]});
}));
router.get('/obituary/:id',guarded(async(req,res)=>{
 const id=String(req.params.id||'');let record;if(/^archive-\d{1,12}$/.test(id))record=await Record.findByPk(Number(id.slice(8)),{raw:true});else if(/^notice-[0-9a-f]{16}$/.test(id))record=await Record.findOne({where:{feed_identifier:id},raw:true});else return fail(res,400,'Invalid record identifier.');
 if(!record||!record.active)return fail(res,404,'Record not found.');res.set('Cache-Control','no-store');res.json({record:publicRecord(record)});
}));
// Server-to-server management API. Browser requests go through the library CMS session proxy.
router.use('/admin/obituaries',(req,res,next)=>{
 const expected=process.env.OBITUARY_ADMIN_KEY||'',received=req.get('x-obituary-admin-key')||'';const a=Buffer.from(expected),b=Buffer.from(received);if(expected.length<32||a.length!==b.length||!crypto.timingSafeEqual(a,b))return fail(res,403,'Admin access unavailable.');res.set('Cache-Control','no-store');next();
});
router.get('/admin/obituaries',guarded(async(req,res)=>{
 const q=String(req.query.q||'').trim().slice(0,120),source=String(req.query.source||'all'),page=Math.max(1,Math.min(100000,Number(req.query.page)||1)),limit=25;
 const conditions=[];if(q)conditions.push({[Op.or]:['person','first_name','last_name','text','funeral_home'].map(k=>({[k]:{[Op.like]:`%${q.replace(/[\\%_]/g,'\\$&')}%`}}))});if(source==='archive')conditions.push({source_type:{[Op.ne]:'funeral_home'}});if(source==='notices')conditions.push({source_type:'funeral_home'});
 const where=conditions.length?{[Op.and]:conditions}:{};const {count,rows}=await Record.findAndCountAll({where,order:[['death_sort','DESC'],['id','DESC']],offset:(page-1)*limit,limit,attributes:{exclude:['text']}});res.json({total:count,page,limit,results:rows});
}));
router.get('/admin/obituaries/:id',guarded(async(req,res)=>{const row=await Record.findByPk(req.params.id);if(!row)return fail(res,404,'Record not found.');res.json(row);}));
router.post('/admin/obituaries/save',express.json({limit:'2mb'}),guarded(async(req,res)=>{
 const input=req.body||{},existing=input.id?await Record.findByPk(input.id):null;if(input.id&&!existing)return fail(res,404,'Record not found.');let row;try{row=sanitized({...existing?.get({plain:true}),...input});}catch(e){return fail(res,400,e.message);}
 const fields=['person','first_name','middle_name','last_name','maiden_name','born','death','published_date','death_sort','text','location','thumbnail','source_url','funeral_home','funeral_home_city','funeral_home_state','source_type','active','record_key'];const data=Object.fromEntries(fields.map(k=>[k,row[k]??null]));data.manually_edited=true;
 if(existing){await existing.update(data);res.json(existing);}else{data.identity_key='manual:'+crypto.randomUUID();const created=await Record.create(data);res.status(201).json(created);}
}));
router.post('/admin/obituaries/delete',express.json({limit:'50kb'}),guarded(async(req,res)=>{const id=Number(req.body?.id);if(!Number.isSafeInteger(id)||id<1)return fail(res,400,'Invalid record ID.');const [updated]=await Record.update({active:false,manually_edited:true},{where:{id}});if(!updated)return fail(res,404,'Record not found.');res.json({ok:true});}));
router.post('/admin/obituaries/sync',guarded(async(_req,res)=>res.json(await syncFeeds())));
router.post('/admin/obituaries/import',bodyParser.raw({type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',limit:'16mb'}),guarded(async(req,res)=>{
 if(!Buffer.isBuffer(req.body))return fail(res,415,'Upload an .xlsx file.');let rows;try{rows=readXlsx(req.body);}catch(e){return fail(res,400,e.message);}if(!rows.length)return fail(res,400,'No rows found.');
 const headers=Object.keys(rows[0]);if(!headers.includes('first_name')&&!headers.includes('person'))return fail(res,400,'Excel must include first_name or person.');
 if(!headers.includes('death_date')&&!headers.includes('death'))return fail(res,400,'Excel must include death_date or death.');
 res.json(await importRecords(Record,rows.map(fromExcel),{origin:'excel_import'}));
}));
router.get('/admin/obituaries/export',guarded(async(_req,res)=>{const records=await Record.findAll({order:[['id','ASC']],raw:true});const segments=Math.min(25,Math.max(1,...records.map(r=>Math.ceil(String(r.text||'').length/30000))));const fields=[...EXPORT_FIELDS];fields.splice(fields.indexOf('obituary_text')+1,0,...Array.from({length:segments-1},(_,i)=>`obituary_text_part${i+2}`));const exported=records.map(r=>{const row=exportRow(r),body=String(row.obituary_text||'');row.obituary_text=body.slice(0,30000);for(let i=1;i<segments;i++)row[`obituary_text_part${i+1}`]=body.slice(i*30000,(i+1)*30000);return row;});const data=writeXlsx(exported,fields);res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.set('Content-Disposition','attachment; filename="fairview-obituaries-export.xlsx"');res.send(data);}));
module.exports=router;
