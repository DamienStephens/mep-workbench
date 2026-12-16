import {JSDOM} from 'jsdom';import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const root=new URL('.',import.meta.url).pathname.replace(/\/$/,'');
const html=fs.readFileSync(root+'/dist/index.html','utf8');const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;w.scrollTo=()=>{};w.print=()=>{};w.structuredClone=structuredClone;w.console=console;w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
Object.assign(globalThis,{document:w.document,localStorage:w.localStorage,window:w});
const ctx=dom.getInternalVMContext();let src=fs.readFileSync(root+'/dist/app.js','utf8');
for(const match of src.matchAll(/^import (.+) from '(.+)';$/gm)){const dep=await import(pathToFileURL(root+'/dist/'+match[2].replace(/^\.\//,'').split('?')[0]));if(match[1].startsWith('* as '))ctx[match[1].slice(5)]=dep;else for(const key of match[1].slice(1,-1).split(',').map(x=>x.trim()))ctx[key]=dep[key];}
src=src.replace(/^import[^\n]+\n/gm,'');vm.runInContext(src+';globalThis.ui={calculator,states,modules,savedLibrary,route,getSnapshot:()=>currentSnapshot};',ctx);const ui=w.ui;const d=w.document;let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++};const change=(name,value)=>{const el=d.querySelector(`[name="${name}"]`);assert.ok(el,`Missing field ${name}`);el.value=String(value);el.dispatchEvent(new w.Event('change',{bubbles:true}));};const open=id=>{w.location.hash=id;ui.route()};const result=()=>d.querySelector('#results')?.textContent||'';
for(const id of ui.modules.filter(m=>!m.hidden).map(m=>m.id)){open(id);ok(d.querySelector('h1'),id+' renders');console.log('MODULE',id,result().slice(0,90));}
open('amps');change('mode','wattsToVA');change('value',800);change('pf',.8);ok(result().includes('1,000')||result().includes('1000'),'Merged watts to VA');ok(!d.querySelector('[name="voltage"]'),'Voltage hidden power conversion');
open('conduit');change('racewayType','pvc80');change('insulation','xhhw2');ok(!d.querySelector('#results .error'),'PVC80 XHHW valid');ok(ui.getSnapshot().inputs.racewayType==='pvc80','snapshot raceway');ok(!result().includes('EMT only'),'expanded conduit scope');
open('drop');change('solveFor','distance');ok(result().includes('Maximum one-way distance'),'reverse distance');ok(!d.querySelector('[name="length"]'),'length hidden');change('solveFor','size');ok(result().includes('Minimum size for voltage drop'),'reverse size');change('impedanceMode','manual');ok(result().includes('manual')||result().includes('Project'),'manual size rejects');change('solveFor','drop');change('impedanceMode','mvPreset');ok(d.querySelector('[name="mvFamily"]'),'MV retained');
open('conductor');change('sizingMode','load');change('sizingLoad',81);ok(result().includes('Suggested standard OCPD'),'load suggests breaker');ok(!d.querySelector('[name="ocpd"]'),'manual breaker hidden');
open('box');d.querySelector('#add-row').click();ok(d.querySelectorAll('.mixed-box-row').length===2,'mixed box add row');const size=d.querySelector('[data-row="1"][data-key="size"]');size.value='10';size.dispatchEvent(new w.Event('change',{bubbles:true}));ok(!d.querySelector('#results .error'),'mixed box calculated');ok(!result().includes('Uniform conductor size only'),'mixed box scope');ok(ui.getSnapshot().inputRows.some(r=>r.value.includes('10 AWG')),'mixed box saved input');
open('fault');ok(!d.querySelector('#results .error'),'fault default calculates');change('sourceMode','transformer');ok(d.querySelector('[name="impedancePercent"]'),'transformer source conditional');ok(!d.querySelector('#results .error'),'transformer fault calculates');
open('load');ok(ui.getSnapshot(),'load snapshot');ok(d.querySelector('#use-service-load'),'service transfer button');const amperes=ui.getSnapshot().result.serviceInputs.load;d.querySelector('#use-service-load').click();ui.route();ok(ui.states.service.load===amperes,'unrounded service transfer');
open('protection');ok(d.querySelector('a[href="#transformer"]'),'combined transformer mode');open('transformer');ok(d.querySelector('a[href="#protection"]'),'old transformer currents route');
open('power');ok(d.querySelector('h1').textContent==='Watts / VA / Amps','old power alias loads combined tool');
open('saved');ok(d.querySelector('#export-backup'),'JSON backup action');ok(d.querySelector('#import-backup'),'JSON import action');

open('motor');change('phase','1');ok(result().includes('supported exact motor table combination'),'phase change rejects incompatible saved voltage');ok(d.querySelector('#export-pdf').disabled,'invalid disables stale export');change('motorVoltage',230);ok(ui.getSnapshot(),'single phase corrected');
change('motorVoltage',115);change('hp',1/6);
ok(!d.querySelector('[name="nameplateCurrent"]')&&ui.getSnapshot(),'breaker results do not need nameplate FLA');
change('overloadEnabled',true);
ok(d.querySelector('[name="nameplateCurrent"]')&&d.querySelector('#results .error'),'opt-in overload asks for a real nameplate value');
change('nameplateCurrent',4);
ok(result().includes('Maximum initial overload trip current'),'explicit nameplate input computes overload');
change('overloadEnabled',false);
ok(!d.querySelector('[name="nameplateCurrent"]')&&!result().includes('Maximum initial overload trip current'),'turning overload off hides its field and result');
ok([...d.querySelectorAll('#results .result-hero .result-kicker')].map(el=>el.textContent).join('|')==='Recommended OCPD|Maximum OCPD|Motor FLA|NEC minimum OCPD','both OCPDs are headlines');
ok([...d.querySelectorAll('#results .result-hero .result-value')].map(el=>el.textContent).join('|')==='10A|15A|4.4A|Not fixed','single-phase fractional values visible');
ok(d.querySelector('#results details.calculation-details').textContent.includes('Minimum motor branch conductor'),'conductor stays in details');
ok([...d.querySelector('[name="hp"]').options].some(o=>o.textContent==='1/6 hp'),'fraction is readable in picker');
change('motorVoltage',230);
ok([...d.querySelectorAll('#results .result-hero .result-value')].map(el=>el.textContent).join('|')==='10A|10A|2.2A|Not fixed','10 A breaker is recommended at an exact 10 A ceiling');
change('device','timeDelay');
ok(result().includes('15 A exceeds the initial limit'),'unchanged fuse policy explains why a recommendation is unavailable');
change('device','inverse');
// Synthetic chart data; real user profiles must never be checked in.
async function importMotor(rows,version=1){const input=d.querySelector('#motor-chart-file');Object.defineProperty(input,'files',{value:[{size:60,text:async()=>JSON.stringify({version,rows})}]});await input.onchange();}
change('motorVoltage',115);
await importMotor([[120,1/6,4.4,12],[277,1/6,1.7,8]]);
ok(result().includes('12AImported chart'),'chart choice replaces the default floor');
ok(ui.getSnapshot().result.motorData.ocpdLimit===15,'chart choice does not affect NEC maximum');
ok(!JSON.stringify(ui.getSnapshot()).includes('[277,'),'whole private profile stays out of calculation snapshots');
change('motorVoltage',277);
ok(result().includes('Not modeled')&&result().includes('1.7AImported chart'),'277 V is chart-only with separate FLA');
ok(!result().includes('Minimum motor branch conductor'),'277 V does not infer NEC conductor sizing');
change('motorVoltage',115);
await importMotor([[120,1/6,4.4,22]]);
ok(result().includes('exceeds the modeled NEC maximum'),'rejects a chart breaker above the code limit');
await importMotor([[120,1/6,5,12]]);
ok(result().includes('does not match the NEC table current'),'conflicting FLA blocks the chart recommendation');
await importMotor([[208,1/6,2.4,9]]);
ok(result().includes('No matching row'),'a missing chart combination does not get a made-up chart size');
await importMotor([[208,1/6,2.4,9],[208,1/6,2.4,9]]);
ok(d.querySelector('#motor-chart-file').parentElement.textContent.includes('duplicate'),'invalid chart cannot replace the prior valid one');
d.querySelector('#remove-motor-chart').click();
ok(result().includes('10APreliminary'),'remove restores the generic recommendation');
change('phase','3');change('motorVoltage',460);change('hp',.5);
await importMotor([[3,480,.5,1.1,9],[1,208,.5,5.4,11]],2);
ok(result().includes('9AImported chart'),'three-phase uses only the exact phase, voltage and HP row');
ok(ui.getSnapshot().result.motorData.ocpdLimit===10,'half-HP three-phase NEC max is independent');
ok(ui.getSnapshot().result.motorData.flc===1.1,'480 V system uses the 460 V NEC column');
d.querySelector('#remove-motor-chart').click();
open('grounding');change('mode','bonding');change('phaseSize','2000');ok(result().includes('12.5%'),'large bonding does not use GEC cap');change('mode','gec');ok(!result().includes('12.5% area'),'GEC distinct');
open('box');d.querySelector('#save-calculation').click();d.querySelector('#record-new-project').value='QA Project';d.querySelector('#record-calculation-name').value='Mixed box';d.querySelector('dialog form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));ok(!d.querySelector('dialog'),'save dialog closes');
open('saved');ok(d.querySelector('[data-record-action="load"]'),'saved record load');ok([...d.querySelectorAll('button')].some(b=>b.textContent==='Project PDF'),'project PDF control');
const {createRecordStore}=await import('./dist/calculation-records.js');const store=createRecordStore(w.localStorage);const backup=store.exportBackup();const original=w.localStorage.getItem('mep-workbench-calculations-v1');
async function importFile(text){const el=d.querySelector('#import-backup');await el.onchange({target:{files:[{size:text.length,text:async()=>text}],value:'fake'}})}
await importFile('{bad json');ok(d.querySelector('#action-status').textContent.includes('Import not performed'),'malformed import rejected');ok(w.localStorage.getItem('mep-workbench-calculations-v1')===original,'malformed import unchanged');
await importFile(JSON.stringify(backup));ok(d.querySelector('.import-review'),'import review shown');d.querySelector('#cancel-import').click();ok(!d.querySelector('.import-review'),'import cancel removes review');ok(w.localStorage.getItem('mep-workbench-calculations-v1')===original,'cancel unchanged');
await importFile(JSON.stringify(backup));d.querySelector('#confirm-import').click();ok(store.list().length===1,'duplicate import skipped');
const copied=structuredClone(backup);copied.data.records[0].calculationName='Conflicting ID copy';copied.data.records[0].snapshot.calculationName='Conflicting ID copy';await importFile(JSON.stringify(copied));d.querySelector('#confirm-import').click();ok(store.list().length===2,'conflict preserves both copies');
const malicious=JSON.stringify(backup).replace('"data":{','"data":{"__proto__":{"polluted":true},');await importFile(malicious);ok(d.querySelector('#action-status').textContent.includes('Import not performed'),'prototype JSON rejected');ok(store.list().length===2,'malicious import unchanged');
const powerModule=ui.modules.find(m=>m.id==='power');const recordsModule=await import('./dist/calculation-records.js');const calcModule=await import('./dist/calc.js');const legacy=recordsModule.createSnapshot(powerModule,{mode:'wattsToVA',watts:800,pf:.8},calcModule.power({mode:'wattsToVA',watts:800,pf:.8}),{appVersion:'2.14.0'});const saved=store.save(legacy,{projectName:'Legacy',calculationName:'Old power'});open('saved');d.querySelector(`[data-record-action="load"][data-record-id="${saved.id}"]`).click();ok(d.querySelector('h1').textContent==='Watts / VA / Amps','saved legacy power migrated');ok(ui.states.amps.value===800&&ui.states.amps.mode==='wattsToVA','legacy exact inputs preserved');ok(store.load(saved.id).snapshot.appVersion==='2.14.0','frozen historical snapshot retained');ok(w.location.hash==='#amps','legacy hash canonicalized');change('value',777);ui.route();ok(ui.states.amps.value===777,'legacy alias edits survive reroute');
ui.states.drop={...ui.states.drop,impedanceMode:'mvPreset',mvFamily:'mv90-epr-2400',mvSize:'1/0',mvTemperature:90,mvArrangement:'nonferrous-touching',phase:'3',parallelSets:1,voltage:2400,voltageMode:'custom',length:1000,current:200,pf:1,solveFor:'size',target:3};open('drop');ok(ui.getSnapshot(),'MV reverse search succeeds');ok(!d.querySelector('#mv-edit-rx'),'reverse search cannot copy stale MV coefficients');ok(!d.querySelector('[data-mv-assumptions]'),'reverse search hides prior-size coefficient panel');

open('box');const malformed=structuredClone(ui.getSnapshot());malformed.inputs.rows=[null];const badRecord=store.save(malformed,{projectName:'Imported malformed',calculationName:'Bad rows'});open('saved');d.querySelector(`[data-record-action="load"][data-record-id="${badRecord.id}"]`).click();ok(d.querySelector('#reset'),'malformed rows keep Reset accessible');ok(d.querySelector('#export-pdf').disabled,'malformed rows cannot export current result');ok(d.querySelector('#results .error'),'malformed rows visibly invalid');ui.route();ok(d.querySelector('#reset'),'malformed rows survive navigation without crash');d.querySelector('#reset').click();ok(ui.getSnapshot(),'Reset recovers malformed loaded input');ok(store.load(badRecord.id).snapshot.inputs.rows[0]===null,'original malformed frozen input left unchanged');
console.log(`Expansion DOM flows: ${checks} checks passed.`);dom.window.close();
