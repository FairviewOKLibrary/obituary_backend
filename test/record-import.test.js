'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
// The service's Sequelize operator symbols are irrelevant for ingestion; this stub
// lets these domain tests run before dependencies are installed in CI.
const Module=require('node:module'),load=Module._load;
Module._load=function(name,...args){if(name==='sequelize')return {Op:{like:Symbol('like')}};return load.call(this,name,...args);};
const {fromExcel,importRecords,sanitized,publicRecord}=require('../libs/recordsService');
Module._load=load;
function fake(){const rows=[];return {rows,async findAll(){return rows.map(x=>({...x}));},async create(data){const row={...data,id:rows.length+1};rows.push(row);return {get(){return {...row};}};},async update(patch,opts){const row=rows.find(x=>x.id===opts.where.id);if(row)Object.assign(row,patch);return [Number(Boolean(row))];}};}
test('Excel import preserves full text, deduplicates feed updates, and respects staff corrections',async()=>{
 const data=fromExcel({first_name:'Raymond',middle_name:'Alton',last_name:'Peterson',death_date:'46355.0',birth_date:'15981.0',funeral_home:'Fairview Funeral Home',obituary_text:'<p>Raymond &amp; loved ones.</p>',obituary_url:'https://example.org/obituaries/raymond'});
 assert.equal(data.death,'2026-11-29');assert.equal(data.born,'1943-10-02');const Record=fake();let outcome=await importRecords(Record,[data]);assert.equal(outcome.inserted,1);assert.match(Record.rows[0].text,/Raymond & loved ones/);
 outcome=await importRecords(Record,[{...data,text:'A new longer obituary description.'}]);assert.equal(outcome.inserted,0);assert.equal(outcome.updated,1);assert.equal(Record.rows.length,1);
 Record.rows[0].text='Corrected by librarian';Record.rows[0].manually_edited=true;Record.rows[0].active=false;
 outcome=await importRecords(Record,[{...data,text:'Overwriting text from funeral home feed',active:true}]);assert.equal(outcome.updated,1);assert.equal(Record.rows[0].text,'Corrected by librarian');assert.equal(Record.rows[0].active,false);
});
test('admin text is made plain and legacy archive numeric URLs remain stable',()=>{const a=sanitized({person:'A B',text:'<p>Hello &amp; goodbye</p>',death:'2026-12-01'});assert.match(a.text,/Hello & goodbye/);assert.equal(a.death_sort,20261201);assert.equal(publicRecord({id:42,person:'A B',source_type:'legacy'}).id,'archive-42');});
