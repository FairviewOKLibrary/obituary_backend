'use strict';
const models=require('../models');
const {DataTypes}=require('sequelize');
const State=models.sequelize.define('ObituaryStoreState',{key:{type:DataTypes.STRING(80),primaryKey:true},value:{type:DataTypes.STRING(100)}},{tableName:'obituary_store_state',timestamps:false});
const {getNotices}=require('./feedService');
const {legacyCopy,fromFeed,importRecords}=require('./recordsService');
let readyPromise;
function ensureReady(){if(!readyPromise){readyPromise=(async()=>{await models.ObituaryRecord.sync();await State.sync();let state=await State.findByPk('legacy_backfill_v1');if(!state){const n=await legacyCopy(models.ObituaryRecord,models.obits);await State.create({key:'legacy_backfill_v1',value:'complete'});console.info(`Obituary store ready; migrated ${n} legacy records.`);}else console.info('Obituary store ready; legacy backfill already complete.');})().catch(e=>{readyPromise=null;throw e;});}return readyPromise;}
let syncing=null;
async function syncFeeds(){await ensureReady();if(syncing)return syncing;syncing=(async()=>{const feed=await getNotices(true);const records=feed.records.map(r=>fromFeed(r,r._funeralHome||'Funeral home')).filter(Boolean);const result=await importRecords(models.ObituaryRecord,records,{origin:'funeral_home_sync'});return {...result,warning:feed.warning||null};})();try{return await syncing;}finally{syncing=null;}}
function startAutoSync(){const minutes=Math.max(0,Math.min(1440,Number(process.env.OBITUARY_AUTO_SYNC_MINUTES??60)));if(!minutes||!(process.env.PIERCE_FUNERAL_HOME||process.env.FAIRVIEW_FUNERAL_HOME))return;const job=()=>syncFeeds().then(r=>console.info('Obituary feed sync:',JSON.stringify({inserted:r.inserted,updated:r.updated,invalid:r.invalid,warning:r.warning}))).catch(e=>console.error('Obituary feed sync failed:',e.message));setTimeout(job,2000).unref();setInterval(job,minutes*60000).unref();}
module.exports={ensureReady,syncFeeds,startAutoSync};
