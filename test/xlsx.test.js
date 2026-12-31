'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readXlsx,writeXlsx,excelDate}=require('../libs/xlsx');
test('XLSX roundtrip preserves obituary text, unicode and safe XML escaping',()=>{
 const columns=['first_name','last_name','birth_date','death_date','obituary_text','obituary_url'];const original=[{first_name:'Raymond',last_name:'Peterson',birth_date:'1943-10-02',death_date:'2026-11-29',obituary_text:'Remembered & loved <forever>\n"Álvaro"',obituary_url:'https://example.org/obituaries/raymond'}];
 const b=writeXlsx(original,columns);assert.equal(b.subarray(0,2).toString(),'PK');assert.deepEqual(readXlsx(b),original);
});
test('Excel serial dates convert to ISO format',()=>{assert.equal(excelDate('46355.0'),'2026-11-29');assert.equal(excelDate('15981.0'),'1943-10-02');assert.equal(excelDate('1975-01-01'),'1975-01-01');});
test('invalid XLSX is rejected',()=>assert.throws(()=>readXlsx(Buffer.from('not an excel file')),/Invalid/));
