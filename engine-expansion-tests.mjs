import assert from 'node:assert/strict';
import * as calc from './dist/calc.js';
let checks=0;
const good=out=>{assert.equal(out.error,undefined,out.error);for(const key of ['results','steps','warnings','sources'])assert.ok(Array.isArray(out[key]));assert.doesNotMatch(JSON.stringify(out),/\bNaN\b|\bInfinity\b/);checks++;return out;};
const bad=out=>{assert.ok(out.error,'Expected validation error');assert.deepEqual(out.results,[]);checks++;};
const row=(out,label)=>{const found=out.results.find(r=>r.label===label);assert.ok(found,`Missing ${label}`);return found;};
const value=(out,label)=>row(out,label).value;
const near=(actual,expected)=>{assert.ok(Math.abs(actual-expected)<=1e-10*Math.max(1,Math.abs(expected)),`${actual} differs from ${expected}`);checks++;};
// Independent printed allowance columns; intentionally NOT rounded total products.
const columns={
 imc:[[.181,.311,.508,.873,1.179,1.924,2.722,4.199,5.610,7.224],[.106,.182,.297,.510,.690,1.125,1.592,2.456,3.281,4.226]],
 rmc:[[.166,.291,.470,.809,1.098,1.806,2.579,3.974,5.305,6.828],[.097,.170,.275,.473,.642,1.056,1.508,2.325,3.103,3.994]],
 pvc40:[[.151,.269,.441,.770,1.052,1.744,2.488,3.852,5.161,6.654],[.088,.157,.258,.450,.616,1.020,1.455,2.253,3.018,3.892]],
 pvc80:[[.115,.217,.365,.656,.907,1.523,2.183,3.414,4.605,5.967],[.067,.127,.213,.383,.530,.891,1.277,1.997,2.693,3.490]]
};
for(const [type,[single,double]] of Object.entries(columns)){
 assert.deepEqual(calc.conductorRaceways[type].sizes.map(r=>r.fill53),single);
 assert.deepEqual(calc.conductorRaceways[type].sizes.map(r=>r.fill31),double);checks+=2;
}
for(const [type,raceway] of Object.entries(calc.conductorRaceways))for(const r of raceway.sizes)for(const [count,key] of [[1,'fill53'],[2,'fill31'],[3,'fill40']]){
 assert.equal(calc.minimumConduitRaceway(type,r[key],count).size,r.size);
 assert.notEqual(calc.minimumConduitRaceway(type,r[key]+1e-10,count)?.size,r.size);
 assert.equal(calc.allowanceCheckStatus(r[key],r[key]).status,'green');checks+=3;
}
for(const args of [['__proto__',.1,1],['emt',NaN,1],['emt',-.1,1],['emt',.1,0],['emt',.1,1.1]]){assert.equal(calc.minimumConduitRaceway(...args),undefined);checks++;}
const xhhw=[.0139,.0181,.0243,.0437,.0590,.0814,.0962,.1146,.1534,.1825,.2190,.2642,.3197,.3904,.4536,.5166,.5782,.6984,.8709,.9923,1.0532];
assert.deepEqual(calc.conductors.map(w=>calc.conduitInsulations.xhhw2.areas[w.size]),xhhw);checks++;
for(const [type,raceway] of Object.entries(calc.conductorRaceways))for(const insulation of ['thhn','xhhw2'])for(const count of [1,2,3,9])for(const size of ['14','12','6','1/0','750']){
 const area=calc.conduitInsulations[insulation].areas[size]*count;
 const evaluated=calc.conduit({trade:'auto',racewayType:type,insulation,rows:[{size,count}]});
 if(!raceway.sizes.some(r=>area<=r[count===1?'fill53':count===2?'fill31':'fill40'])){bad(evaluated);continue;}
 const out=good(evaluated);
 near(row(out,'Conductor area').rawValue,area);
 assert.equal(value(out,'Permitted fill'),count===1?53:count===2?31:40);
 assert.equal(value(out,`Selected ${raceway.label}`),`${raceway.sizes.find(r=>area<=r[count===1?'fill53':count===2?'fill31':'fill40']).size} in.`);checks+=2;
}
const fill={trade:'auto',rows:[{size:'12',count:4}]};
assert.deepEqual(calc.conduit({...fill,insulation:'xhhw2',rows:[{size:'12',count:4,insulation:''}]}),calc.conduit({...fill,insulation:'xhhw2'}));checks++;
const mixed=good(calc.conduit({...fill,racewayType:'rmc',insulation:'thhn',rows:[{size:'12',count:4},{size:'10',count:2,insulation:'xhhw2'}]}));
near(row(mixed,'Conductor area').rawValue,4*.0133+2*.0243);
const failFill=good(calc.conduit({...fill,trade:'1/2',racewayType:'pvc80',insulation:'xhhw2',rows:[{size:'12',count:10}]}));
assert.equal(value(failFill,'Fill check'),'Exceeds fill limit');assert.equal(row(failFill,'Actual fill').status,'red');
for(const extra of [{racewayType:'__proto__'},{racewayType:'steel'},{insulation:'thw'},{rows:[]},{rows:[null]},{rows:[{size:'12',count:0}]},{rows:[{size:'12',count:1.1}]},{rows:[{size:'12',count:null}]},{rows:[{size:'12',count:true}]},{rows:[{size:'12',count:1001}]},{rows:[{size:'12',count:1,insulation:'invalid'}]},{rows:[{size:'invalid',count:1}]},{trade:'unsupported'},{rows:[{size:'750',count:1000}]}])bad(calc.conduit({...fill,...extra}));
const sizing={terminal:75,ambient:30,parallelSets:1,material:'copper',configuration:'three-phase-3-wire'};
for(const [sizingLoad,ocpd] of [[.1,10],[10,10],[10.000000001,15],[20,20],[20.000000001,25],[83,90],[100,100],[100.000000001,110],[475,500]]){
 const input={...sizing,sizingLoad,parallelSets:sizingLoad>400?2:1};
 const out=good(calc.conductorFromLoad(input)),baseline=calc.conductor({...input,ocpd});
 assert.equal(value(out,'Suggested standard OCPD'),ocpd);
 assert.deepEqual(out.results.slice(0,-2),baseline.results);
 assert.ok(out.steps.some(s=>s.includes('No further 125%')));checks+=3;
}
for(const sizingLoad of [0,-1,4001,'',null,true,NaN,Infinity])bad(calc.conductorFromLoad({...sizing,sizingLoad}));
bad(calc.conductorFromLoad({...sizing,sizingLoad:100,voltageDropEnabled:true,current:101,voltage:208,phase:3,length:100,target:3}));
good(calc.conductorFromLoad({...sizing,sizingLoad:100,voltageDropEnabled:true,current:80,voltage:208,phase:3,length:100,target:3}));
for(const solveFor of ['size','distance']){const original={solveFor,target:2.25};assert.equal(calc.migrateDropState(original).target,2.25);assert.deepEqual(original,{solveFor,target:2.25});checks+=2;}
assert.equal(calc.migrateDropState({target:2.25}).target,undefined);checks++;
const d={mode:'size',size:'12',target:3,current:50,length:200,voltage:208,phase:3,material:'copper',pf:1,raceway:'steel',parallelSets:1,impedanceMode:'table9'};
assert.equal(value(good(calc.reverseDrop(d)),'Minimum size for voltage drop'),'4 AWG');
const maximum=good(calc.reverseDrop({...d,mode:'distance',size:'6'}));
near(row(maximum,'Maximum one-way distance').rawValue,208*.03*1000/(Math.sqrt(3)*50*.49));
assert.equal(value(maximum,'Maximum one-way distance'),147.047);
assert.ok(row(maximum,'Percentage voltage drop').rawValue<=3);checks+=2;
for(const material of ['copper','aluminum'])for(const phase of [1,3])for(const raceway of ['pvc','steel','aluminum'])for(const pf of [.7,1])for(const parallelSets of [1,2,4]){
 const input={...d,material,phase,raceway,pf,parallelSets,current:100,length:400};
 const out=good(calc.reverseDrop(input)),size=value(out,'Minimum size for voltage drop').split(' ')[0];
 assert.ok(row(out,'Percentage voltage drop').rawValue<=input.target);
 const candidates=calc.conductors.filter(w=>calc.dropImpedance[w.size]&&(material!=='aluminum'||w.size!=='14')&&(parallelSets===1||w.cm>=105600));
 const index=candidates.findIndex(w=>w.size===size);
 if(index>0){const prev=calc.drop({...input,size:candidates[index-1].size});assert.ok(prev.error||row(prev,'Percentage voltage drop').rawValue>input.target);}
 const distance=good(calc.reverseDrop({...input,mode:'distance',size}));
 assert.ok(row(distance,'Percentage voltage drop').rawValue<=input.target);checks+=2;
}
const exact=calc.drop({...d,size:'6'}).results.find(r=>r.label==='Percentage voltage drop').rawValue;
assert.equal(value(good(calc.reverseDrop({...d,target:exact})),'Minimum size for voltage drop'),'6 AWG');
assert.equal(value(good(calc.reverseDrop({...d,target:exact-1e-10})),'Minimum size for voltage drop'),'4 AWG');
const manual={...d,mode:'distance',voltageMode:'custom',voltage:13800,impedanceMode:'manual',resistance:.1,reactance:.04,pf:.85,parallelSets:3,impedanceBasis:'Project cable R1/X1'};
const m=good(calc.reverseDrop(manual));
assert.deepEqual(m,calc.reverseDrop({...manual,size:'bad',material:'bad',raceway:'bad',length:'bad'}));
assert.ok(m.warnings.some(s=>s.includes('shunt capacitance')));checks+=2;
for(const [id,family] of Object.entries(calc.mvCableFamilies)){
 const input={...d,impedanceMode:'mvPreset',voltageMode:'custom',voltage:family.voltage,mvFamily:id,mvArrangement:family.arrangements[0].id,mvTemperature:family.temperature,current:100,length:2000};
 const out=good(calc.reverseDrop(input));assert.ok(out.results.some(r=>r.label==='Cable preset'));
 const mvSize=value(out,'Minimum size for voltage drop').split(' ')[0];
 const distance=good(calc.reverseDrop({...input,mode:'distance',mvSize}));assert.ok(row(distance,'Percentage voltage drop').rawValue<=3);checks+=2;
}
for(const delta of [{mode:'bad'},{target:0},{target:100},{target:NaN},{target:null},{target:true},{current:0},{current:-1},{length:0},{length:null},{voltage:0},{voltage:601},{phase:2},{pf:0},{parallelSets:0},{parallelSets:1.5},{raceway:'bad'},{material:'bad'},{impedanceMode:'bad'},{length:1e9},{mode:'size',impedanceMode:'manual',resistance:.1,reactance:.1}])bad(calc.reverseDrop({...d,...delta}));
for(const delta of [{size:'700'},{size:'14',material:'aluminum'},{size:'12',parallelSets:2},{current:1e-320},{current:1e300},{current:1e10}])bad(calc.reverseDrop({...d,mode:'distance',...delta}));
bad(calc.reverseDrop({...manual,resistance:0,reactance:.1,pf:1}));
bad(calc.reverseDrop({...manual,reactance:-.1}));
// Mixed-size worked example uses each component's correct largest-size basis.
const b={volume:30,clamps:true,studs:0,rows:[{size:'12',conductors:4,grounds:3,yokes:1},{size:'10',conductors:2,grounds:2}]};
const box=good(calc.boxMixed(b));
assert.equal(value(box,'Required box volume'),24.125);
assert.equal(value(box,'Grounding-conductor volume'),3.125);
assert.equal(value(box,'Device-yoke volume'),4.5);
assert.equal(value(box,'Internal-clamp volume'),2.5);checks+=4;
for(const size of ['14','12','10','8','6'])for(const grounds of [0,1,4,5,8])for(const studs of [0,1,2])for(const clamps of [false,true]){
 const uniform={size,conductors:4,grounds,yokes:1,terminalBlocks:2,studs,clamps,volume:200};
 const out=good(calc.boxMixed({rows:[uniform],studs,clamps,volume:200}));
 assert.equal(value(out,'Required box volume'),value(calc.box(uniform),'Required box volume'));checks++;
}
const pigtail=good(calc.boxMixed({...b,studs:2,rows:[...b.rows,{size:'6',pigtails:1}]}));
assert.equal(value(pigtail,'Internal-clamp volume'),5);assert.equal(value(pigtail,'Support-fitting volume'),10);assert.equal(value(pigtail,'Insulated-conductor volume'),14);checks+=3;
const oneLargeGround=good(calc.boxMixed({volume:100,clamps:true,rows:[{size:'14',conductors:4,grounds:4},{size:'6',grounds:1}]}));
assert.equal(value(oneLargeGround,'Grounding-conductor volume'),6.25);assert.equal(value(oneLargeGround,'Internal-clamp volume'),5);checks+=2;
const device=good(calc.boxMixed({volume:100,rows:[{size:'14',conductors:4,yokes:1},{size:'6',conductors:1,terminalBlocks:1}],clamps:false}));
assert.equal(value(device,'Device-yoke volume'),4);assert.equal(value(device,'Terminal-block volume'),5);checks+=2;
for(const volume of [24.125-1e-10,24.125,24.125+1e-10]){const out=good(calc.boxMixed({...b,volume}));assert.equal(row(out,'Volume check').status,volume<24.125?'red':'green');checks++;}
for(const delta of [{rows:[]},{rows:[null]},{rows:[{size:'4',conductors:1}]},{rows:[{size:'12',conductors:0}]},{rows:[{size:'12',conductors:null}]},{rows:[{size:'12',grounds:1.2}]},{rows:[{size:'12',conductors:true}]},{rows:[{size:'12',yokes:1001}]},{studs:3},{studs:1.5},{volume:-1},{volume:Infinity},{clamps:'false'}])bad(calc.boxMixed({...b,...delta}));
bad(calc.boxMixed({rows:[{size:'6',pigtails:1}],volume:30}));
console.log(`${checks} engine-expansion source, boundary, inverse, load and mixed-box checks passed`);
