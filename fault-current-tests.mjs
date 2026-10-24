import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {faultCurrent,faultCurrentSizes,faultCurrentSizeOptions,faultCurrentRaceways,faultCurrentSources} from './dist/fault-current.js';

let checks=0;
const good=out=>{
 assert.equal(out.error,undefined,out.error);
 for(const key of ['results','steps','warnings','sources'])assert.ok(Array.isArray(out[key]),key);
 for(const row of out.results)for(const key of ['value','rawValue'])if(typeof row[key]==='number')assert.ok(Number.isFinite(row[key]),`${row.label}: finite ${key}`);
 assert.doesNotMatch(JSON.stringify(out),/NaN|Infinity/);
 checks++;return out;
};
const bad=out=>{
 assert.equal(typeof out.error,'string');assert.ok(out.error.length>0);
 for(const key of ['results','steps','warnings','sources'])assert.deepEqual(out[key],[]);
 checks++;return out;
};
const value=(out,label)=>out.results.find(row=>row.label===label)?.value;
const current=out=>value(out,'Estimated available fault current');
const close=(actual,expected,relative=1e-12)=>{assert.ok(Math.abs(actual-expected)<=Math.max(Math.abs(expected)*relative,1e-12),`${actual} != ${expected}`);checks++;};
const base={sourceMode:'known',sourceFaultCurrent:50000,voltage:480,phase:3,material:'copper',size:'500',length:100,parallelSets:1,raceway:'steel'};
const transformer={...base,sourceMode:'transformer',kva:1500,impedancePercent:3.5};

// Independent source fixture: four selected columns of Eaton Table 4, p. 242.
const fixture=[
 ['14',389,389,237,237],['12',617,617,376,376],['10',981,982,599,599],
 ['8',1557,1559,951,952],['6',2425,2430,1481,1482],['4',3806,3826,2346,2350],
 ['3',4774,4811,2952,2961],['2',5907,6044,3713,3730],['1',7293,7493,4645,4678],
 ['1/0',8925,9317,5777,5838],['2/0',10755,11424,7187,7301],['3/0',12844,13923,8826,9110],
 ['4/0',15082,16673,10741,11174],['250',16483,18594,12122,12862],['300',18177,20868,13910,14923],
 ['350',19704,22737,15484,16813],['400',20566,24297,16671,18506],['500',22185,26706,18756,21391],
 ['600',22965,28033,20093,23451],['750',24137,29735,21766,25976],['1000',25278,31491,23478,28779]
];
assert.deepEqual(faultCurrentSizes,fixture.map(row=>row[0]));
assert.deepEqual(Object.keys(faultCurrentRaceways),['steel','nonmagnetic']);
assert.deepEqual(faultCurrentSizeOptions()[9],['1/0','1/0 AWG']);
assert.deepEqual(faultCurrentSizeOptions().at(-1),['1000','1000 kcmil']);
for(const [size,...columns] of fixture)for(const [column,material,raceway] of [[0,'copper','steel'],[1,'copper','nonmagnetic'],[2,'aluminum','steel'],[3,'aluminum','nonmagnetic']])for(const phase of [1,3]){
 const out=good(faultCurrent({...base,size,material,raceway,phase})),C=columns[column],factor=phase===3?Math.sqrt(3):2;
 assert.equal(value(out,'Conductor C factor'),C);
 const f=factor*base.length*base.sourceFaultCurrent/(C*base.parallelSets*base.voltage);
 close(value(out,'Point-to-point f factor'),f);
 close(current(out),base.sourceFaultCurrent/(1+f));
 assert.match(value(out,'Conductor basis'),new RegExp(material));
 assert.equal(out.results[0].rawValue,current(out));
 assert.equal(out.results[0].displayValue,current(out).toFixed(1));
}

// Eaton printed p. 238 System A/B X2, without added motor contribution.
for(const [patch,expected,tolerance] of [
 [{sourceFaultCurrent:57279,length:25,parallelSets:6},55137,3],
 [{sourceFaultCurrent:38184,length:30,parallelSets:4,raceway:'nonmagnetic'},36761,3],
 // Printed p. 240 single-phase L-L X2 and X3.
 [{sourceFaultCurrent:24802,length:25,phase:1,voltage:240},20116,2],
 [{sourceFaultCurrent:20116,length:50,phase:1,voltage:240,size:'3'},7300,2]
]){
 const out=good(faultCurrent({...base,...patch}));
 assert.ok(Math.abs(current(out)-expected)<=tolerance,'Manufacturer worked example permits printed intermediate rounding');checks++;
}

// Transformer source uses the entered %Z, never an unstated 0.9 correction.
for(const phase of [1,3])for(const voltage of [120,208,240,480,600])for(const parallelSets of [1,2,20]){
 const p={...transformer,phase,voltage,parallelSets},out=good(faultCurrent(p));
 const fla=p.kva*1000/(voltage*(phase===3?Math.sqrt(3):1)),isc=fla*100/p.impedancePercent;
 close(value(out,'Transformer full-load current'),fla);
 close(value(out,'Source fault current'),isc);
 const known=good(faultCurrent({...p,sourceMode:'known',sourceFaultCurrent:isc}));
 close(current(out),current(known));
 assert.ok(current(out)<=isc);
 assert.match(out.warnings.join(' '),/no nameplate-impedance tolerance/);
}
const nominal=good(faultCurrent({...transformer,length:0}));
close(current(nominal),1500000/(Math.sqrt(3)*480)*100/3.5);
const adjusted=good(faultCurrent({...transformer,impedancePercent:3.5*.9,length:0}));
close(current(adjusted),current(nominal)/.9);
assert.match(adjusted.steps.join(' '),/entered %Z is used unchanged/);

// Source-mode isolation makes hidden stale UI values harmless.
assert.deepEqual(faultCurrent({...base,kva:NaN,impedancePercent:{}}),faultCurrent(base));
assert.deepEqual(faultCurrent({...transformer,sourceFaultCurrent:'invalid'}),faultCurrent(transformer));
const frozen=Object.freeze({...base});good(faultCurrent(frozen));assert.deepEqual(frozen,base);

// Source terminals, increasing lengths, materials, conduit and parallel sharing.
for(const phase of [1,3]){
 const out=good(faultCurrent({...base,phase,length:0}));
 assert.equal(current(out),base.sourceFaultCurrent);
 assert.equal(value(out,'Point-to-point f factor'),0);
 assert.equal(value(out,'Point-to-point multiplier'),1);
 assert.equal(value(out,'Fault-current reduction'),0);
 let last=Infinity;
 for(const length of [0,1,10,100,1000,10000]){const n=current(good(faultCurrent({...base,phase,length})));assert.ok(n<last);last=n;checks++;}
 let prior=0;
 for(const parallelSets of [1,2,3,20]){const n=current(good(faultCurrent({...base,phase,parallelSets})));assert.ok(n>prior);prior=n;checks++;}
}
assert.ok(current(faultCurrent({...base,material:'aluminum'}))<current(faultCurrent(base)));
assert.ok(current(faultCurrent({...base,raceway:'nonmagnetic'}))>current(faultCurrent(base)));
assert.ok(current(faultCurrent({...base,size:'1000'}))>current(faultCurrent({...base,size:'500'})));
assert.deepEqual(faultCurrent({...base,phase:'3',size:500,voltage:' 480 ',length:'1e2',parallelSets:'1',sourceFaultCurrent:'5e4'}),faultCurrent(base));
good(faultCurrent({...base,voltage:.1}));good(faultCurrent({...transformer,impedancePercent:100}));
good(faultCurrent({...base,phase:3,faultType:'three-phase'}));good(faultCurrent({...base,phase:1,faultType:'line-to-line'}));

// No coerced nulls, arrays, booleans, objects, blank strings, hex or infinities.
const malformed=[undefined,null,'','   ',true,false,[],[1],{},NaN,Infinity,-Infinity,'not a number','0x10','1e9999'];
for(const field of ['sourceFaultCurrent','voltage','length','parallelSets'])for(const invalid of malformed)bad(faultCurrent({...base,[field]:invalid}));
for(const field of ['kva','impedancePercent'])for(const invalid of malformed)bad(faultCurrent({...transformer,[field]:invalid}));
for(const p of [undefined,null,false,0,[],[base],'bad'])bad(faultCurrent(p));
for(const field of ['sourceMode','phase','material','raceway','size'])for(const invalid of malformed)bad(faultCurrent({...base,[field]:invalid}));
for(const patch of [
 {sourceMode:'utility'},{sourceMode:'Transformer'},{phase:0},{phase:2},{phase:4},{phase:'1.0'},
 {material:'Copper'},{material:'cu'},{material:'steel'},{raceway:'pvc'},{raceway:'cable'},{raceway:'constructor'},
 {size:'700'},{size:'1,000'},{size:'0000'},{size:0},{size:1.5},{size:'16'},
 {voltage:0},{voltage:-1},{voltage:600.0001},{voltage:690},{voltage:13800},
 {sourceFaultCurrent:0},{sourceFaultCurrent:-1},{length:-.00001},
 {parallelSets:0},{parallelSets:-1},{parallelSets:1.5},{parallelSets:21},{parallelSets:9007199254740992},
 {size:'1',parallelSets:2},{size:'14',parallelSets:20},
 {faultType:'line-to-neutral'},{faultType:'ground'},{faultType:'line-to-line'},{phase:1,faultType:'three-phase'},
 {length:'1e-10000'},{voltage:'1e-10000'},{sourceFaultCurrent:'1e-10000'}
])bad(faultCurrent({...base,...patch}));
for(const patch of [{kva:0},{kva:-1},{impedancePercent:0},{impedancePercent:-1},{impedancePercent:100.0001},{kva:'1e-10000'},{impedancePercent:'1e-10000'}])bad(faultCurrent({...transformer,...patch}));
for(const patch of [
 {length:Number.MAX_VALUE},{length:Number.MIN_VALUE},{voltage:Number.MIN_VALUE},
 {sourceFaultCurrent:Number.MAX_VALUE,length:1e100}
])bad(faultCurrent({...base,...patch}));
for(const patch of [{kva:Number.MAX_VALUE},{kva:Number.MIN_VALUE},{impedancePercent:Number.MIN_VALUE},{voltage:Number.MIN_VALUE}])bad(faultCurrent({...transformer,...patch}));

// Small positive values never display a false zero. No artificial short-circuit
// result is emitted for genuine floating-point overflow/underflow.
const tiny=good(faultCurrent({...base,sourceFaultCurrent:1e-20,length:0}));
assert.equal(current(tiny),1e-20);assert.match(tiny.results[0].displayValue,/e-/);
good(faultCurrent({...base,length:'0e-10000'}));
good(faultCurrent({...base,sourceFaultCurrent:1e200,length:0}));

const warnings=good(faultCurrent({...transformer,phase:1,voltage:240})).warnings.join(' ');
for(const phrase of [/arc-flash/,/coordination/,/SCCR/,/code-compliance/,/not a guaranteed maximum/,/line-to-neutral/,/60 Hz application is assumed/,/Motor, generator, inverter/,/full winding/,/ampacity/])assert.match(warnings,phrase);
for(const source of faultCurrentSources){assert.match(source.url,/^https:\/\/www\.eaton\.com\//);assert.match(source.category,/Manufacturer/);}
const report=readFileSync(new URL('./FAULT-CURRENT-SOURCES.md',import.meta.url),'utf8');
assert.match(report,/600 V/);assert.match(report,/No values are interpolated/);assert.match(report,/not a claimed Table 4 frequency label/);
// Output references are independent copies; callers cannot mutate future output.
const changed=good(faultCurrent(base));changed.sources[0].label='changed';assert.notEqual(faultCurrent(base).sources[0].label,'changed');
console.log(`Fault-current engine: ${checks} checks passed.`);
