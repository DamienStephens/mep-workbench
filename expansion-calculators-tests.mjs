import assert from 'node:assert/strict';
import fs from 'node:fs';
import {motor,grounding,load,motorFLC,equipmentGroundTable,expansionSources,motorHpOptions,motorVoltageOptions} from './dist/expansion-calculators.js';
import {expansionModules} from './dist/expansion-modules.js';
const engines={motor,grounding,load};
const defaults=id=>Object.fromEntries(expansionModules.find(m=>m.id===id).fields.map(f=>[f.key,f.value]));
const value=(o,label)=>{assert.ok(!o.error,o.error);const r=o.results.find(r=>r.label===label);assert.ok(r,`Missing ${label}`);return r.value;};
const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),`${a} != ${b}`);
let count=0;
const test=(name,fn)=>{fn();count++;};
const error=(fn,p,pattern)=>{const o=fn(p);assert.match(o.error,pattern);assert.deepEqual(o.results,[]);assert.ok(o.sources.length);};
const M={...defaults('motor'),overloadEnabled:true,nameplateCurrent:13.5,overloadBasis:'qualified125'},G=defaults('grounding'),L=defaults('load');
const zeroLoad={...L,area:1,connectedLightingVA:0,receptacleVA:0,otherNoncontinuousVA:0,otherContinuousVA:0,motorVA:0,largestMotorVA:0,heatingVA:0,coolingVA:0,minimumHeatingCircuitAmps:0,occupancy:'retail'};

test('registry default contracts and source URLs',()=>{
 assert.deepEqual(expansionModules.map(m=>m.id),['motor','grounding','load']);
 for(const m of expansionModules){const p=defaults(m.id),before=JSON.stringify(p),o=engines[m.id](p);assert.ok(!o.error,o.error);assert.equal(JSON.stringify(p),before);for(const key of ['results','steps','warnings','sources'])assert.ok(Array.isArray(o[key])&&o[key].length);assert.ok(m.limitations.length);for(const s of o.sources){assert.equal(new URL(s.url).protocol,'https:');assert.ok(s.label);assert.ok(!s.verificationStatus);}}
 for(const s of Object.values(expansionSources))assert.equal(new URL(s.url).protocol,'https:');
});
test('10 hp / 460 V: table versus nameplate and standard device ceiling',()=>{
 const o=motor(M);assert.equal(value(o,'NEC table full-load current'),14);assert.equal(value(o,'Required conductor ampacity'),17.5);assert.equal(value(o,'Recommended OCPD'),20);assert.equal(value(o,'Maximum OCPD'),35);assert.equal(value(o,'Maximum initial overload trip current'),16.875);assert.equal(o.motorData.conductorSize,'14');
 const changed=motor({...M,nameplateCurrent:11});assert.equal(changed.motorData.flc,14);assert.equal(changed.motorData.ocpdLimit,35);assert.equal(changed.motorData.overloadLimit,13.75);
});
test('ICC 50 hp 460 V worked example, distinct overload',()=>{
 const o=motor({...M,hp:50,nameplateCurrent:62,device:'timeDelay'});assert.equal(o.motorData.flc,65);assert.equal(o.motorData.conductorAmpacity,81.25);assert.equal(o.motorData.conductorSize,'4');assert.equal(o.motorData.ocpdLimit,125);assert.equal(o.motorData.overloadLimit,77.5);
});
test('single-phase 5 hp 230 V; 115% overload; nontime fuse',()=>{
 const o=motor({...M,phase:'1',hp:5,motorVoltage:230,nameplateCurrent:26,overloadBasis:'other115',device:'nonTimeDelay'});assert.equal(o.motorData.flc,28);assert.equal(o.motorData.conductorAmpacity,35);assert.equal(o.motorData.conductorSize,'10');assert.equal(o.motorData.ocpdLimit,90);close(o.motorData.overloadLimit,29.9);
});
test('table endpoints and phase-specific options',()=>{
 assert.deepEqual(motorVoltageOptions({phase:'1'}).map(r=>r[0]),[115,208,230]);assert.deepEqual(motorVoltageOptions({phase:'3'}).map(r=>r[0]),[208,230,460,575]);assert.equal(motorHpOptions({phase:'1'}).at(-1)[0],10);assert.equal(motorHpOptions({phase:'3'}).at(-1)[0],100);
 assert.equal(motor({...M,phase:'1',hp:1.5,motorVoltage:115}).motorData.flc,20);assert.equal(motor({...M,hp:100,motorVoltage:208}).motorData.flc,273);assert.equal(motor({...M,hp:100,motorVoltage:575}).motorData.flc,99);
});
for(const [phase,t] of Object.entries(motorFLC))for(const row of t.rows)for(let j=0;j<t.voltages.length;j++)test(`supported FLC ${phase}ph ${row[0]}hp ${t.voltages[j]}V`,()=>{
 const o=motor({...M,phase,hp:row[0],motorVoltage:t.voltages[j]});assert.ok(!o.error,o.error);assert.equal(o.motorData.flc,row[j+1]);assert.equal(o.motorData.conductorAmpacity,row[j+1]*1.25);assert.ok(value(o,'Adjusted conductor ampacity')>=o.motorData.conductorAmpacity-1e-6);
});

test('fractional single-phase NEC 430.248 anchors and phase-specific labels',()=>{
 const anchors=[[1/6,'1/6 hp',4.4,2.4,2.2],[1/4,'1/4 hp',5.8,3.2,2.9],[1/3,'1/3 hp',7.2,4,3.6],[1/2,'1/2 hp',9.8,5.4,4.9],[3/4,'3/4 hp',13.8,7.6,6.9],[1,'1 hp',16,8.8,8]];
 assert.deepEqual(motorHpOptions({phase:'1'}).slice(0,6),anchors.map(([hp,label])=>[hp,label]));
 for(const [hp,,...amps] of anchors) for(const [i,motorVoltage] of [115,208,230].entries()) {
  const result=motor({...M,phase:'1',hp,motorVoltage});
  assert.equal(result.motorData.flc,amps[i]);
  assert.ok(result.steps.some(step=>step.includes('430.32(B)(1)')));
 }
 for(const hp of [1/25,1/8,2/3,1.25]) error(motor,{...M,phase:'1',hp,motorVoltage:115},/No interpolation/);
});
test('small motor OCPD uses device-specific ratings, next size, and exact boundary',()=>{
 const one={...M,phase:'1',hp:1/6,motorVoltage:115,nameplateCurrent:4};
 const breaker=motor(one);
 assert.equal(value(breaker,'Recommended OCPD'),10);
 assert.equal(value(breaker,'Maximum OCPD'),15);
 const fuse=motor({...one,device:'timeDelay',motorVoltage:230});
 assert.equal(value(fuse,'Recommended OCPD'),'None');
 assert.equal(value(fuse,'Maximum OCPD'),6);
 const exact=motor({...one,hp:1/3,motorVoltage:208});
 assert.equal(value(exact,'Recommended OCPD'),10);
 assert.equal(value(exact,'Maximum OCPD'),10);
 for(const [phase,table] of Object.entries(motorFLC)) for(const [hp] of table.rows) for(const motorVoltage of table.voltages) for(const device of ['inverse','timeDelay','nonTimeDelay']){
  const result=motor({...M,phase,hp,motorVoltage,device});
  assert.ok(!result.error,result.error);
  const {recommendedOcpd,ocpdLimit,conductorAmpacity}=result.motorData;
  const floor=device==='inverse'?10:15;
  if(ocpdLimit<floor) assert.equal(recommendedOcpd,undefined);
  else assert.ok(recommendedOcpd>=Math.max(floor,conductorAmpacity)-1e-9 && recommendedOcpd<=ocpdLimit);
 }
});
test('nameplate FLA is only required for the opt-in overload check',()=>{
 const on=motor(M),off=motor({...M,overloadEnabled:false,nameplateCurrent:''});
 assert.ok(!off.error);
 for(const k of ['flc','recommendedOcpd','ocpdLimit','conductorSize']) assert.equal(off.motorData[k],on.motorData[k]);
 assert.ok(!Object.hasOwn(off.motorData,'overloadLimit'));
 assert.ok(!off.results.some(row=>/overload trip|nameplate current/i.test(row.label)));
 assert.ok(motor({...M,nameplateCurrent:''}).error);
});
test('motor ambient and terminal limitations change conductor',()=>{
 assert.equal(motor({...M,terminal:60}).motorData.conductorSize,'12');assert.notEqual(motor({...M,ambient:80}).motorData.conductorSize,motor(M).motorData.conductorSize);assert.ok(!motor({...M,ambient:-10}).error);
});
for(const patch of [{phase:'2'},{phase:'1',hp:15},{hp:.1},{hp:11},{motorVoltage:480},{nameplateCurrent:''},{nameplateCurrent:0},{terminal:90},{ambient:81},{ambient:-11},{material:'steel'},{device:'instantaneous'},{overloadBasis:'auto'}])test(`reject motor ${JSON.stringify(patch)}`,()=>error(motor,{...M,...patch},/./));
test('motor does not apply ordinary small-conductor breaker caps',()=>{assert.equal(motor(M).motorData.ocpdLimit,35);assert.equal(motor(M).motorData.conductorSize,'14');});

const egcCu=['14','12','10','8','6','4','3','2','1','1/0','2/0','3/0','4/0','250','350','400','500'];
const egcAl=['12','10','8','6','4','2','1','1/0','2/0','3/0','4/0','250','350','400','600','600','750'];
for(let i=0;i<equipmentGroundTable.length;i++)test(`EGC table boundary ${equipmentGroundTable[i][0]}`,()=>{
 const rating=equipmentGroundTable[i][0];assert.equal(grounding({...G,ocpd:rating}).groundingData.size,egcCu[i]);assert.equal(grounding({...G,ocpd:rating,groundMaterial:'aluminum'}).groundingData.size,egcAl[i]);if(i<equipmentGroundTable.length-1)assert.equal(grounding({...G,ocpd:rating+.000001}).groundingData.size,egcCu[i+1]);
});
test('EGC nonstandard 225 A uses 300 A row',()=>assert.equal(grounding({...G,ocpd:225}).groundingData.size,'4'));
test('EGC proportional area increase and no rounding down',()=>{
 const o=grounding({...G,upsize:'proportional',minimumPhaseSize:'2/0',installedPhaseSize:'4/0'});assert.equal(o.groundingData.baseSize,'6');assert.equal(o.groundingData.size,'4');close(o.groundingData.requiredCM,26240*211600/133100);
 assert.equal(grounding({...G,upsize:'proportional',minimumPhaseSize:'2/0',installedPhaseSize:'2/0'}).groundingData.size,'6');
});
for(const patch of [{ocpd:4000.001},{ocpd:0},{ocpd:-1},{ocpd:''},{upsize:'proportional',minimumPhaseSize:'4/0',installedPhaseSize:'2/0'},{upsize:'proportional',minimumPhaseSize:'bogus'},{groundMaterial:'steel'},{mode:'piping'}])test(`reject EGC ${JSON.stringify(patch)}`,()=>error(grounding,{...G,...patch},/./));
const gec={...G,mode:'gec',phaseMaterial:'copper',phaseSize:'3/0',parallelSets:1,electrode:'general'};
for(const [s,w] of [['2','8'],['1','6'],['1/0','6'],['2/0','4'],['3/0','4'],['4/0','2'],['350','2'],['400','1/0'],['600','1/0'],['700','2/0'],['1100','2/0'],['1250','3/0']])test(`GEC Cu boundary ${s}`,()=>assert.equal(grounding({...gec,phaseSize:s}).groundingData.size,w));
for(const [s,w] of [['1/0','8'],['2/0','6'],['3/0','6'],['4/0','4'],['250','4'],['300','2'],['500','2'],['600','1/0'],['900','1/0'],['1000','2/0'],['1750','2/0'],['2000','3/0']])test(`GEC Al supply boundary ${s}`,()=>assert.equal(grounding({...gec,phaseMaterial:'aluminum',phaseSize:s}).groundingData.size,w));
test('NFPA parallel GEC example uses area of one phase',()=>{const o=grounding({...gec,phaseSize:'500',parallelSets:2});assert.equal(o.groundingData.equivalentCM,1000000);assert.equal(o.groundingData.size,'2/0');});
test('electrode caps require confirmation and do not increase smaller base',()=>{
 error(grounding,{...gec,phaseSize:'750',electrode:'rod'},/Confirm/);assert.equal(grounding({...gec,phaseSize:'750',electrode:'rod',electrodeOnlyConfirmed:true}).groundingData.size,'6');assert.equal(grounding({...gec,phaseSize:'2',electrode:'rod',electrodeOnlyConfirmed:'true'}).groundingData.size,'8');assert.equal(grounding({...gec,phaseSize:'750',electrode:'concrete',electrodeOnlyConfirmed:true}).groundingData.size,'4');error(grounding,{...gec,groundMaterial:'aluminum',electrode:'concrete',electrodeOnlyConfirmed:true},/copper only/);
});
test('bonding high-area does NOT use capped GEC table',()=>{
 const p={...gec,phaseSize:'400',parallelSets:5,mode:'bonding',bondingScope:'common'},o=grounding(p);assert.equal(o.groundingData.size,'250');assert.equal(o.groundingData.basisCM,2000000);assert.equal(grounding({...p,mode:'gec'}).groundingData.size,'3/0');assert.equal(grounding({...p,bondingScope:'individual'}).groundingData.size,'1/0');
});
test('large bonding same-material only and output scope bound',()=>{
 error(grounding,{...gec,mode:'bonding',phaseSize:'2000',groundMaterial:'aluminum',bondingScope:'common'},/mixed-material/);assert.equal(grounding({...gec,mode:'bonding',phaseMaterial:'aluminum',groundMaterial:'aluminum',phaseSize:'2000',bondingScope:'common'}).groundingData.size,'250');error(grounding,{...gec,mode:'bonding',phaseSize:'2000',parallelSets:20,bondingScope:'common'},/exceeds/);
});
for(const patch of [{parallelSets:0},{parallelSets:1.2},{parallelSets:21},{phaseSize:'14',parallelSets:2},{phaseMaterial:'steel'},{phaseMaterial:'aluminum',phaseSize:'14'},{electrode:'ground-ring'}])test(`reject GEC ${JSON.stringify(patch)}`,()=>error(grounding,{...gec,...patch},/./));

test('default commercial office schedule',()=>{const o=load(L);assert.equal(o.loadData.demandVA,45500);assert.equal(o.loadData.lighting,13000);assert.equal(o.loadData.receptacles,14000);assert.equal(o.loadData.motorAdder,1000);close(o.serviceInputs.load,45500/(Math.sqrt(3)*208));assert.equal(o.serviceInputs.configuration,'three-phase-4-wire');assert.equal(o.schedule.reduce((a,r)=>a+r.demandVA,0),45500);});
test('lighting table continuous allowance is not applied twice',()=>{assert.equal(load({...zeroLoad,occupancy:'office',area:10000}).loadData.lighting,13000);assert.equal(load({...zeroLoad,occupancy:'retail',area:10000}).loadData.lighting,19000);assert.equal(load({...zeroLoad,occupancy:'retail',area:10000,connectedLightingVA:20000}).loadData.lighting,25000);});
test('warehouse demand boundaries 12,500 VA',()=>{const basis={...zeroLoad,occupancy:'warehouse'};assert.equal(load({...basis,connectedLightingVA:10000}).loadData.lighting,12500);assert.equal(load({...basis,connectedLightingVA:10000.8}).loadData.lighting,12500.5);assert.equal(load({...basis,area:12500}).loadData.lighting,13750);});
test('receptacle first 10 kVA boundary',()=>{assert.equal(load({...zeroLoad,receptacleVA:10000}).loadData.receptacles,10000);assert.equal(load({...zeroLoad,receptacleVA:10002}).loadData.receptacles,10001);assert.equal(load({...zeroLoad,receptacleVA:20000}).loadData.receptacles,15000);});
test('office receptacle floor is AFTER demand factors',()=>{const o=load({...zeroLoad,occupancy:'office',area:12000,receptacleVA:12000});assert.equal(o.loadData.receptacles,12000);});
test('continuous and motor adders are not duplicated',()=>{const o=load({...zeroLoad,otherContinuousVA:1000,otherNoncontinuousVA:1000,motorVA:6000,largestMotorVA:4000});assert.equal(o.loadData.demandVA,1.9+1250+1000+6000+1000);assert.equal(o.loadData.motorAdder,1000);});
test('motor-adjusted cooling can exceed larger raw heating load',()=>{const o=load({...zeroLoad,heatingVA:11000,coolingVA:10000,minimumHeatingCircuitAmps:15,hvacMode:'noncoincident',noncoincidentConfirmed:true});assert.equal(value(o,'Heating / cooling selection'),'Cooling scenario');assert.equal(o.loadData.demandVA,12501.9);assert.equal(o.loadData.motorAdder,2500);});
test('heating case retains only the operating general-motor adder',()=>{const o=load({...zeroLoad,heatingVA:20000,coolingVA:10000,minimumHeatingCircuitAmps:15,motorVA:6000,largestMotorVA:4000,hvacMode:'noncoincident',noncoincidentConfirmed:true});assert.equal(value(o,'Heating / cooling selection'),'Heating scenario');assert.equal(o.loadData.demandVA,27001.9);assert.equal(o.loadData.motorAdder,1000);});
test('simultaneous HVAC counts both and largest motor once',()=>{const o=load({...zeroLoad,heatingVA:11000,coolingVA:10000,minimumHeatingCircuitAmps:15,motorVA:6000,largestMotorVA:4000,hvacMode:'simultaneous'});assert.equal(o.loadData.demandVA,29501.9);assert.equal(o.loadData.motorAdder,2500);});
test('heating branch floor controls handoff not artificial demand VA',()=>{const o=load({...zeroLoad,heatingVA:1000,minimumHeatingCircuitAmps:100});assert.equal(o.loadData.demandVA,1001.9);assert.equal(o.serviceInputs.load,100);assert.ok(o.loadData.rawCurrent<100);});
test('exact current handoff and suggested arrangements',()=>{const o=load({...zeroLoad,phase:'1',voltage:240,receptacleVA:12001});close(o.serviceInputs.load,o.loadData.demandVA/240);assert.equal(o.serviceInputs.configuration,'split-phase-3-wire');assert.equal(load({...zeroLoad,phase:'1',voltage:120}).serviceInputs.configuration,'single-phase-2-wire');assert.equal(o.serviceInputs.load,value(o,'Service sizing current'));});
for(const patch of [{area:0},{area:''},{voltage:0},{voltage:1001},{phase:'2'},{occupancy:'hotel'},{motorVA:100,largestMotorVA:101},{motorVA:100,largestMotorVA:0},{otherContinuousVA:-1},{heatingVA:1000,minimumHeatingCircuitAmps:0},{heatingVA:0,minimumHeatingCircuitAmps:1},{hvacMode:'noncoincident',heatingVA:1000,coolingVA:1000,minimumHeatingCircuitAmps:10,noncoincidentConfirmed:false},{area:1e308,otherContinuousVA:1e308}])test(`reject load ${JSON.stringify(patch)}`,()=>error(load,{...L,...patch},/./));
test('invalid primitives and nonfinite numbers fail safely',()=>{for(const fn of Object.values(engines)){assert.ok(fn(null).error);assert.ok(fn({}).error);}for(const bad of [NaN,Infinity,-Infinity,' ',null,true]){error(motor,{...M,nameplateCurrent:bad},/./);error(grounding,{...G,ocpd:bad},/./);error(load,{...L,area:bad},/./);}});
test('source/scope text includes current NEC numbering and restrictions',()=>{
 const source=fs.readFileSync('dist/expansion-calculators.js','utf8');assert.match(source,/Table 430\.52\(C\)\(1\)/);assert.match(source,/220\.47/);assert.match(source,/220\.43/);assert.match(source,/250\.102\(C\)\(1\)/);assert.match(source,/mixed-material bonding/);assert.match(source,/preliminary candidate/);assert.match(source,/no additional 125%/i);assert.ok(!source.includes('verificationStatus:'));
});
test('fuse-only standard ratings do not incorrectly round a 4.2 A fuse ceiling to 10 A',()=>{const o=motor({...M,hp:1.5,motorVoltage:575,device:'timeDelay',nameplateCurrent:2.3});assert.equal(o.motorData.flc,2.4);assert.equal(o.motorData.ocpdLimit,6);assert.equal(o.motorData.overloadLimit,2.875);assert.equal(motor({...M,hp:1.5,motorVoltage:575,device:'inverse'}).motorData.ocpdLimit,10);});
test('unknown prototype-name motor phase fails without throwing',()=>{error(motor,{...M,phase:'__proto__'},/supported/)});
test('exact proportional EGC boundary does not over-round from float noise',()=>{const o=grounding({...G,mode:'egc',ocpd:60,groundMaterial:'copper',upsize:'proportional',minimumPhaseSize:'10',installedPhaseSize:'4/0'});assert.equal(o.groundingData.size,'4/0');});
console.log(`${count} expansion calculator checks passed`);
