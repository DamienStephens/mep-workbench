// Preliminary RMS symmetrical, bolted-fault estimate for one conductor segment.
// Eaton / Bussmann, Short-Circuit Current Calculations (2014), pp. 237–242.
// Table 4, 600 V columns, THREE SINGLE CONDUCTORS in conduit, not 3/C cable.
// C = 1 / impedance per foot. No temperature/frequency correction is invented.
const sourceUrl='https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/solution-center/bus-ele-tech-lib-electrical-formulas.pdf';
export const faultCurrentSources=Object.freeze([
 Object.freeze({label:'Eaton / Bussmann: point-to-point symmetrical short-circuit method, printed p. 237; source assumptions and worked examples, pp. 238–240',url:`${sourceUrl}#page=1`,category:'Manufacturer method'}),
 Object.freeze({label:'Eaton / Bussmann: Table 4, printed p. 242; 600 V C factors for three single conductors in steel or nonmagnetic conduit',url:`${sourceUrl}#page=6`,category:'Manufacturer data'})
]);
export const faultCurrentSizes=Object.freeze(['14','12','10','8','6','4','3','2','1','1/0','2/0','3/0','4/0','250','300','350','400','500','600','750','1000']);
export const faultCurrentRaceways=Object.freeze({steel:'Steel conduit',nonmagnetic:'Nonmagnetic conduit'});
export const faultCurrentSizeOptions=()=>faultCurrentSizes.map(size=>[size,`${size} ${Number(size)>=250?'kcmil':'AWG'}`]);
// Rows follow faultCurrentSizes. Values are published data, not K/CM estimates.
const cValues=Object.freeze({
 copper:Object.freeze({
  steel:Object.freeze([389,617,981,1557,2425,3806,4774,5907,7293,8925,10755,12844,15082,16483,18177,19704,20566,22185,22965,24137,25278]),
  nonmagnetic:Object.freeze([389,617,982,1559,2430,3826,4811,6044,7493,9317,11424,13923,16673,18594,20868,22737,24297,26706,28033,29735,31491])
 }),
 aluminum:Object.freeze({
  steel:Object.freeze([237,376,599,951,1481,2346,2952,3713,4645,5777,7187,8826,10741,12122,13910,15484,16671,18756,20093,21766,23478]),
  nonmagnetic:Object.freeze([237,376,599,952,1482,2350,2961,3730,4678,5838,7301,9110,11174,12862,14923,16813,18506,21391,23451,25976,28779])
 })
});
const fail=error=>({error,results:[],steps:[],warnings:[],sources:[]});
const number=v=>{
 if(typeof v==='number')return v;
 if(typeof v!=='string'||!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()))return NaN;
 const n=Number(v);
 // A nonzero decimal string must not silently underflow to a valid zero length.
 return n===0&&/[1-9]/.test(v.trim().split(/e/i)[0])?NaN:n;
};
const positive=n=>Number.isFinite(n)&&n>0;
const display=n=>n===0?'0':Math.abs(n)<.000001||Math.abs(n)>=1e9?n.toExponential(5):String(Number(n.toPrecision(8)));
const currentRow=(label,n)=>({label,value:n,rawValue:n,displayValue:n<.05||n>=1e12?n.toExponential(5):n.toFixed(1),unit:'A'});
const numericRow=(label,n,unit)=>({label,value:n,rawValue:n,displayValue:display(n),...(unit?{unit}:{})});

/**
 * Required common inputs: sourceMode, voltage (V L-L), phase (1/3), material,
 * size, raceway, length (one-way ft), parallelSets. Transformer mode requires
 * kva and impedancePercent; known mode requires sourceFaultCurrent (A RMS sym).
 * Only the active source mode is read. The input object is never changed.
 */
export function faultCurrent(p){
 if(!p||typeof p!=='object'||Array.isArray(p))return fail('Enter the source and conductor-segment inputs.');
 if(!['transformer','known'].includes(p.sourceMode))return fail('Choose a transformer kVA / %Z source or a known source fault current.');
 if(![1,3,'1','3'].includes(p.phase))return fail('Choose single-phase line-to-line or balanced three-phase fault current.');
 if(!['copper','aluminum'].includes(p.material))return fail('Choose copper or aluminum conductors.');
 if(typeof p.raceway!=='string'||!Object.hasOwn(faultCurrentRaceways,p.raceway))return fail('Choose steel or nonmagnetic conduit for the published C factor.');
 const size=['string','number'].includes(typeof p.size)?String(p.size):'',index=faultCurrentSizes.indexOf(size);
 if(index<0)return fail('Choose a published conductor size from 14 AWG through 1000 kcmil; 700 kcmil is not tabulated. No interpolation is used.');
 const V=number(p.voltage),L=number(p.length),sets=number(p.parallelSets),phase=Number(p.phase);
 if(!positive(V)||V>600)return fail('Enter line-to-line voltage greater than 0 V and no more than 600 V. This C-factor model does not support medium voltage.');
 if(!Number.isFinite(L)||L<0)return fail('Enter a finite nonnegative one-way conductor length in feet.');
 if(!Number.isInteger(sets)||sets<1||sets>20)return fail('Enter 1–20 identical parallel sets, one conductor per phase in each set.');
 if(sets>1&&index<faultCurrentSizes.indexOf('1/0'))return fail('This module supports parallel conductors only at 1/0 AWG or larger; smaller parallel installations need separate engineering review.');
 // Optional explicit fault selectors must agree with the phase-specific scope.
 const faultType=phase===3?'three-phase':'line-to-line';
 if(p.faultType!==undefined&&p.faultType!==faultType)return fail('This module supports balanced three-phase faults or single-phase line-to-line faults only. Line-to-neutral and ground faults are not modeled.');
 const C=cValues[p.material][p.raceway][index],factor=phase===3?Math.sqrt(3):2;
 let sourceCurrent,fullLoad,kva,percentZ;
 if(p.sourceMode==='transformer'){
  kva=number(p.kva);percentZ=number(p.impedancePercent);
  if(!positive(kva))return fail('Enter a finite transformer rating greater than 0 kVA.');
  if(!positive(percentZ)||percentZ>100)return fail('Enter transformer impedance greater than 0% and no more than 100%. Use the applicable full-winding %Z.');
  fullLoad=(kva/V)*(1000/(phase===3?Math.sqrt(3):1));
  sourceCurrent=(fullLoad/percentZ)*100;
  if(!positive(fullLoad)||!positive(sourceCurrent))return fail('The transformer calculation exceeds the supported numeric range. Revise the input magnitudes.');
 }else{
  sourceCurrent=number(p.sourceFaultCurrent);
  if(!positive(sourceCurrent))return fail('Enter a finite known source fault current greater than 0 A RMS symmetrical at the beginning of this segment.');
 }
 const f=L===0?0:(factor*L/(C*sets))*(sourceCurrent/V);
 const multiplier=1/(1+f),downstream=sourceCurrent*multiplier,reduction=(f/(1+f))*100;
 if(!Number.isFinite(f)||f<0||(L>0&&f===0)||!positive(multiplier)||!positive(downstream)||!Number.isFinite(reduction))return fail('The point-to-point calculation exceeds the supported numeric range. Revise the input magnitudes.');
 const metal=p.material==='copper'?'Copper':'Aluminum',wire=`${size} ${Number(size)>=250?'kcmil':'AWG'}`,kind=phase===3?'Balanced three-phase bolted fault':'Single-phase line-to-line bolted fault';
 const results=[
  currentRow('Estimated available fault current',downstream),
  currentRow('Source fault current',sourceCurrent),
  numericRow('Fault-current reduction',reduction,'%'),
  {label:'Fault model',value:kind},
  {label:'Conductor basis',value:`${wire} ${metal.toLowerCase()} · ${sets} set(s) · ${faultCurrentRaceways[p.raceway].toLowerCase()}`},
  numericRow('Conductor C factor',C,'ft/Ω'),
  numericRow('Point-to-point f factor',f),
  numericRow('Point-to-point multiplier',multiplier),
  ...(fullLoad!==undefined?[currentRow('Transformer full-load current',fullLoad)]:[])
 ];
 const steps=[
  ...(p.sourceMode==='transformer'?[
   `Transformer full-load current = ${kva} kVA × 1000 / (${phase===3?'√3 × ':''}${V} V line-to-line) = ${display(fullLoad)} A.`,
   `Source fault current = ${display(fullLoad)} A × 100 / ${percentZ}% = ${display(sourceCurrent)} A RMS symmetrical. Infinite primary source assumed; entered %Z is used unchanged.`
  ]:[`Known source current = ${display(sourceCurrent)} A RMS symmetrical at ${V} V line-to-line, at the beginning of this conductor segment. It must describe the same ${phase===3?'three-phase':'single-phase line-to-line'} fault model.`]),
  `Eaton Table 4: ${wire} ${metal.toLowerCase()}, three single conductors in ${faultCurrentRaceways[p.raceway].toLowerCase()}, 600 V data column; C = ${C} ft/Ω. No interpolation or conductor-temperature adjustment.`,
  `f = ${phase===3?'√3':'2'} × ${L} ft one-way × ${display(sourceCurrent)} A / (${C} × ${sets} × ${V} V) = ${display(f)}. ${phase===1?'The factor 2 includes the equal outgoing and return conductor paths; do not double the entered length.':'Use line-to-line voltage and one-way length.'}`,
  `M = 1 / (1 + f) = ${display(multiplier)}. Estimated fault current = ${display(sourceCurrent)} A × M = ${display(downstream)} A RMS symmetrical. All arithmetic uses unrounded values.`
 ];
 const warnings=[
  'Preliminary point-to-point estimate only. It is not an arc-flash study, protective-device coordination study, interrupting-rating selection, SCCR verification, or code-compliance certification.',
  'Models a bolted fault on one radial conductor segment only. No line-to-neutral or ground faults, DC/asymmetrical peak current, X/R correction, protective-device clearing time, or current-limiting action is calculated.',
  'Uses the published 600 V three-single-conductor C factors unchanged. 60 Hz application is assumed; actual conductor temperature, geometry, cable construction, and impedance require project verification. Factory multiconductor cable, busway, and medium voltage are outside this model.',
  'Motor, generator, inverter and other local fault contributions are not added. The result is not a guaranteed maximum or minimum available fault current.',
  'Conductor ampacity, installation eligibility and equipment ratings are not checked. Parallel sets assume identical material, size, length and arrangement in separate matching raceways with equal sharing.',
  ...(p.sourceMode==='transformer'?['Infinite primary-source assumption omits utility and upstream impedance. Entered transformer %Z is used exactly as supplied: no nameplate-impedance tolerance or supply-voltage variation is automatically applied. Establish the appropriate study inputs before using the estimate.']:['Known source fault current must be verified for this location, voltage and fault type. This segment calculation does not transform voltage, derive a single-phase source from a three-phase value, or verify the upstream study.']),
  ...(phase===1?['Single-phase means line-to-line across the full winding, with equal outgoing and return conductors. Do not use a center-tapped line-to-neutral voltage or assume this is the worst fault on a split-phase system.']:[])
 ];
 return {results,steps,warnings,sources:faultCurrentSources.map(source=>({...source}))};
}
