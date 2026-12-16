// Bounded NEC 2023 engines. See EXPANSION-SOURCES.md for verification and exclusions.
// Imports reuse the workbench's independently tested ampacity/CM/rating data.
import { conductors, standardOcpdRatings } from './calc.js?v=2.15.6';
const nfpa='https://link.nfpa.org/publications/70/2023';
export const expansionSources=Object.freeze({
 motor:{label:'NEC 2023 Article 430: 430.6, 430.22, 430.32 and Table 430.52(C)(1)',url:`${nfpa}/chapters/4/articles/430`},
 motorRatings:{label:'Eaton: 2023 NEC 240.6(A), standard ratings and additional fuse-only 1/3/6/601 A sizes',url:'https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/code-updates/bus-ele-br-11318-2023-NEC-code-changes.pdf'},
 motorTraining:{label:'ICC / Hunter Technical Services: motor calculations (2024), 2023 rule references',url:'https://www.iccsafe.org/wp-content/uploads/Session-96-Motor-Calculations.pdf'},
 motorTables:{label:'Eaton NEMA contactors and starters: reproduced Tables 430.248 and 430.250 (manufacturer reference)',url:'https://www.eaton.com/content/dam/eaton/products/industrialcontrols-drives-automation-sensors/nema-contactors-and-starters-v5-t2-ca08100006e.pdf'},
 motorThree:{label:'Schneider Electric: Table 430.250 induction-motor current reference; older-edition reproduction',url:'https://productinfo.se.com/8536db0901_motorcontrolsolutions_db/8536db0901-db-motor-control-solutions/English/8536DB0901R0119%20Motor%20Control%20Solutions%20for%20the%20North%20American%20MarketSchnei_0000295698.xml/%24/Full-LoadCurrentThree-PhaseAlternat-70E6F773'},
 grounding:{label:'NEC 2023 Article 250: 250.66, 250.102(C)(1), 250.122 and installation restrictions',url:`${nfpa}/chapters/2/articles/250`},
 groundingGuide:{label:'NFPA: Grounding and Bonding, Using the Tables in Article 250 (2020 reference, hosted by City of Salinas)',url:'https://www.salinas.gov/files/sharedassets/city/v/1/fire-department/documents/grounding-bonding-fact-sheet.pdf'},
 load:{label:'NEC 2023 Article 220: 220.42(A), 220.43, 220.45, 220.47, 220.50, 220.51 and 220.60',url:`${nfpa}/chapters/2/articles/220`},
 loadHeating:{label:'NFPA 2023-cycle second revision 8098: 220.51 heating at 100% and largest branch-rating floor; development text, not final viewer verification',url:'https://www.nfpa.org/api/files?path=%2Ffiles%2FAboutTheCodes%2F70%2F70_A2022_NEC_P02_SD_SRStatements.pdf'},
 loadResearch:{label:'NFPA CMP-2 published revision record: existing Article 220 text and 2023 section numbering; proposals are not adopted code',url:'https://docinfofiles.nfpa.org/files/AboutTheCodes/70/70_A2025_NEC_P02_FD_PIResponses.pdf'},
 service:{label:'NEC 2023 230.42(A): service conductor load basis; 100%-rated equipment exception not modeled',url:`${nfpa}/chapters/2/articles/230`},
 ampacity:{label:'NEC 2023 Table 310.16 and 310.15(B)(1): ampacity and ambient correction',url:`${nfpa}/chapters/3/articles/310`}
});
const fail=(error,sources=[])=>({error,results:[],steps:[],warnings:[],sources});
const numeric=v=>(typeof v==='number'||typeof v==='string')&&String(v).trim()!==''&&Number.isFinite(Number(v));
const nums=(p,keys)=>p&&keys.every(k=>numeric(p[k]));
const fmt=n=>Number(n.toFixed(4));
const wire=s=>`${s} ${Number(s)>=250?'kcmil':'AWG'}`;
const yes=v=>v===true||v==='true';
const make=(results,steps,warnings,sources,extra={})=>results.some(r=>typeof r.value==='number'&&!Number.isFinite(r.value))?fail('The calculation exceeds the supported numeric range.',sources):({results,steps,warnings,sources,...extra});
const motorRefs=[expansionSources.motor,expansionSources.motorTraining,expansionSources.motorRatings,expansionSources.motorTables,expansionSources.motorThree,expansionSources.ampacity];
// Rows are HP then currents, with NO interpolation or scaling between voltage columns.
// Continuous-duty, normal-speed/normal-torque motors in the exact listed rows.
export const motorFLC=Object.freeze({
 '1':{voltages:[115,208,230],rows:[
 [1/6,4.4,2.4,2.2],[1/4,5.8,3.2,2.9],[1/3,7.2,4.0,3.6],[1/2,9.8,5.4,4.9],[3/4,13.8,7.6,6.9],[1,16,8.8,8],
 [1.5,20,11,10],[2,24,13.2,12],[3,34,18.7,17],[5,56,30.8,28],[7.5,80,44,40],[10,100,55,50]
 ]},
 '3':{voltages:[208,230,460,575],rows:[
 [1/2,2.4,2.2,1.1,.9],[3/4,3.5,3.2,1.6,1.3],[1,4.6,4.2,2.1,1.7],
 [1.5,6.6,6,3,2.4],[2,7.5,6.8,3.4,2.7],[3,10.6,9.6,4.8,3.9],[5,16.7,15.2,7.6,6.1],
 [7.5,24.2,22,11,9],[10,30.8,28,14,11],[15,46.2,42,21,17],[20,59.4,54,27,22],
 [25,74.8,68,34,27],[30,88,80,40,32],[40,114,104,52,41],[50,143,130,65,52],
 [60,169,154,77,62],[75,211,192,96,77],[100,273,248,124,99]
 ]}
});
const fractionalMotorHp=new Map([[1/6,'1/6'],[1/4,'1/4'],[1/3,'1/3'],[1/2,'1/2'],[3/4,'3/4']]);
const motorHpLabel=hp=>fractionalMotorHp.get(hp)??String(hp);
export const motorHpOptions=s=>(motorFLC[String(s?.phase)]?.rows??[]).map(r=>[r[0],`${motorHpLabel(r[0])} hp`]);
export const motorVoltageOptions=s=>(motorFLC[String(s?.phase)]?.voltages??[]).map(v=>[v,`${v} V table column`]);
const motorDevices={inverse:{label:'Inverse-time circuit breaker',multiplier:2.5},timeDelay:{label:'Dual-element time-delay fuse',multiplier:1.75},nonTimeDelay:{label:'Nontime-delay fuse',multiplier:3}};
const ambientFactor=t=>t<=10?1.15:t<=15?1.12:t<=20?1.08:t<=25?1.04:t<=30?1:t<=35?.96:t<=40?.91:t<=45?.87:t<=50?.82:t<=55?.76:t<=60?.71:t<=65?.65:t<=70?.58:t<=75?.5:.41;
export function motor(p){
 if(!nums(p,['hp','motorVoltage','terminal','ambient']))return fail('Enter finite horsepower, table voltage, terminal rating and ambient temperature.',motorRefs);
 const checkOverload=yes(p.overloadEnabled);
 const phase=String(p.phase),table=Object.hasOwn(motorFLC,phase)?motorFLC[phase]:null,hp=Number(p.hp),voltage=Number(p.motorVoltage),row=table?.rows.find(r=>r[0]===hp),column=table?.voltages.indexOf(voltage);
 if(!table||!row||column<0)return fail('Choose a supported exact motor table combination: listed single-phase rows from 1/6–10 hp at 115/208/230 V, or three-phase induction 1/2–100 hp at 208/230/460/575 V. No interpolation.',motorRefs);
 if(!Object.hasOwn(motorDevices,p.device))return fail('Select an inverse-time breaker, dual-element time-delay fuse, or nontime-delay fuse.',motorRefs);
 if(checkOverload&&!['qualified125','other115'].includes(p.overloadBasis))return fail('Select the verified nameplate service-factor / temperature-rise qualification for overload protection.',motorRefs);
 const nameplate=checkOverload&&numeric(p.nameplateCurrent)?Number(p.nameplateCurrent):0,terminal=Number(p.terminal),ambient=Number(p.ambient),material=p.material;
 if(checkOverload&&(nameplate<=0||nameplate>10000))return fail('For the optional overload check, enter the motor nameplate FLA (greater than 0 A and up to 10,000 A).',motorRefs);
 if(![60,75].includes(terminal)||!['copper','aluminum'].includes(material)||ambient< -10||ambient>80)return fail('Use copper or aluminum, 60°C or verified 75°C terminals, and −10 to 80°C ambient.',motorRefs);
 const flc=row[column+1],minimum=flc*1.25,factor=ambientFactor(ambient),prefix=material==='copper'?'cu':'al',device=motorDevices[p.device];
 const selected=conductors.find(w=>Number.isFinite(w[prefix+terminal])&&Math.min(w[prefix+'90']*factor,w[prefix+terminal])>=minimum);
 if(!selected)return fail('No single supported conductor through 750 kcmil meets the motor ampacity at this ambient. Parallel-motor conductors are outside this tool.',motorRefs);
 const deviceRatings=p.device==='inverse'?standardOcpdRatings:[...new Set([...standardOcpdRatings,1,3,6,601])].sort((a,b)=>a-b);
 const rawOcpd=fmt(flc*device.multiplier),ocpd=deviceRatings.find(a=>a>=rawOcpd),overloadFactor=p.overloadBasis==='qualified125'?1.25:1.15,overload=nameplate*overloadFactor;
 if(!ocpd)return fail('The initial OCPD limit exceeds the modeled standard ratings.',motorRefs);
 // A starting point to check against the time-current curve, not an NEC requirement.
 const recommendationFloor=p.device==='inverse'?10:15;
 const recommendedOcpd=deviceRatings.find(a=>a>=Math.max(recommendationFloor,fmt(minimum))&&a<=ocpd);
 const allowed=Math.min(selected[prefix+'90']*factor,selected[prefix+terminal]);
 return make([
 {label:'Recommended OCPD',value:recommendedOcpd??'None',...(recommendedOcpd?{unit:'A'}:{statusText:`${recommendationFloor} A exceeds the initial limit`})},
 {label:'Maximum OCPD',value:ocpd,unit:'A'},
 {label:'Minimum motor branch conductor',value:`${wire(selected.size)} ${material==='copper'?'Cu':'Al'}`},
 {label:'NEC table full-load current',value:flc,unit:'A'},
 {label:'Required conductor ampacity',value:fmt(minimum),unit:'A'},
 {label:'Adjusted conductor ampacity',value:fmt(allowed),unit:'A'},
 ...(checkOverload?[{label:'Maximum initial overload trip current',value:fmt(overload),unit:'A'},
 {label:'Motor nameplate current',value:nameplate,unit:'A'}]:[]),
 {label:'OCPD table percentage',value:device.multiplier*100,unit:'%'},
 ...(checkOverload?[{label:'Overload percentage',value:overloadFactor*100,unit:'%'}]:[]),
 {label:'Conductor ambient factor',value:factor}
 ],[
 `Table ${phase==='1'?'430.248':'430.250'}: ${motorHpLabel(hp)} hp, ${voltage} V motor column, ${phase}-phase = ${flc} A. Table current determines this branch conductor and short-circuit / ground-fault limit, not nameplate current.`,
 `430.22: required conductor ampacity = ${flc} × 1.25 = ${fmt(minimum)} A. One motor circuit per raceway, ${phase==='1'?2:3} current-carrying conductors; no bundling adjustment.`,
 `${wire(selected.size)} ${material}: min(90°C ampacity ${selected[prefix+'90']} × ambient factor ${factor}, ${terminal}°C termination ampacity ${selected[prefix+terminal]}) = ${fmt(allowed)} A. Small-conductor general-circuit OCPD caps are not substituted for Article 430 motor protection.`,
 `Table 430.52(C)(1), ${device.label}: ${flc} × ${device.multiplier} = ${fmt(rawOcpd)} A.${ocpd>rawOcpd?` Next standard rating ${ocpd} A is the modeled ceiling under 430.52(C)(1)(a).`:` This is a standard ${ocpd} A rating.`}`,
 `Recommended OCPD (preliminary): smallest modeled standard ${device.label.toLowerCase()} at or above 125% of table FLC and at least ${recommendationFloor} A, without exceeding the initial maximum. ${recommendedOcpd?`Candidate: ${recommendedOcpd} A. `:`No recommendation: ${recommendationFloor} A exceeds the modeled initial maximum. `}This is a Workbench sizing convention, not an NEC threshold. Check starting current and the device trip curve.`,
 checkOverload?`${hp<=1?'430.32(B)(1), when a separate device is used for a motor that starts automatically':'430.32(A)(1)'}: ${nameplate} A nameplate × ${overloadFactor} = ${fmt(overload)} A maximum initial separate overload trip current. ${overloadFactor===1.25?'Requires marked service factor at least 1.15 OR marked temperature rise no more than 40°C.':'All other modeled motors use 115%.'}`:'Optional overload check not run. Verify motor overload protection separately; the branch breaker does not replace it.'
 ],[
 'Recommended OCPD is a preliminary candidate. Verify motor starting against the device trip curve, equipment markings, coordination and interrupting rating. Maximum OCPD is the initial NEC table limit with standard-size rounding where permitted; starting-related increases are not modeled.',
 ...(checkOverload?['Overload output is a trip-current ceiling, not necessarily a relay dial setting. Follow the listed starter/relay manufacturer’s selection and ambient-compensation instructions. No 430.32(C) restart/starting allowance is applied.']:[]),
 ...(checkOverload&&hp<=1?['For motors at or below 1 hp, the displayed overload value only applies to the separate-device case. Review 430.32(B) and (D) for integral protection or nonautomatic starting, and confirm equipment markings.']:[]),
 'Only listed rows for continuous-duty, normal-speed/normal-torque AC motors are modeled. VFD inputs, nameplate-based equipment exceptions, wound-rotor/synchronous motors, hermetic compressors, multispeed, intermittent-duty, fire pumps and motor feeders are excluded.',
 'Motor voltage is the NEC rated-motor table column, not a general system-voltage conversion: use 230 V for the permitted 220–240 V range, 460 V for 440–480 V, and 575 V for 550–600 V. Verify actual motor rating. Grounding, fill and voltage drop remain separate.'
 ],motorRefs,{motorData:{flc,conductorAmpacity:minimum,recommendedOcpd,ocpdLimit:ocpd,...(checkOverload?{overloadLimit:overload}:{}),conductorSize:selected.size}});
}

export const groundingSizes=[...conductors.map(({size,cm})=>({size,cm})),...[800,900,1000,1100,1250,1500,1750,2000].map(n=>({size:String(n),cm:n*1000}))];
const cm=s=>groundingSizes.find(w=>w.size===String(s))?.cm;
export const groundingSizeOptions=groundingSizes.map(w=>[w.size,wire(w.size)]);
// Table 250.122, bounded through 4000 A. Values above this bound are deliberately absent.
export const equipmentGroundTable=[
 [15,'14','12'],[20,'12','10'],[60,'10','8'],[100,'8','6'],[200,'6','4'],[300,'4','2'],[400,'3','1'],[500,'2','1/0'],[600,'1','2/0'],[800,'1/0','3/0'],[1000,'2/0','4/0'],[1200,'3/0','250'],[1600,'4/0','350'],[2000,'250','400'],[2500,'350','600'],[3000,'400','600'],[4000,'500','750']
];
// Table 250.66 thresholds: equivalent phase CM, copper/aluminum input columns and Cu/Al output.
const gecRows=[[66360,105600,'8','6'],[105600,167800,'6','4'],[167800,250000,'4','2'],[350000,500000,'2','1/0'],[600000,900000,'1/0','3/0'],[1100000,1750000,'2/0','4/0'],[Infinity,Infinity,'3/0','250']];
const groundRefs=[expansionSources.grounding,expansionSources.groundingGuide];
export function grounding(p){
 if(!p||!['egc','gec','bonding'].includes(p.mode))return fail('Select equipment grounding, grounding electrode conductor, or main/system/common supply-side bonding jumper.',groundRefs);
 if(!['copper','aluminum'].includes(p.groundMaterial))return fail('Select copper or aluminum grounding/bonding conductor material.',groundRefs);
 const outputColumn=p.groundMaterial==='copper'?2:3,metal=p.groundMaterial==='copper'?'Cu':'Al';
 const warnings=['This is a conductor-size calculation, not an electrode layout or fault-path verification. Mechanical protection, continuity, corrosion, approved connectors, actual bonding location and adopted-code requirements need separate review.'];
 if(p.groundMaterial==='aluminum')warnings.push('Aluminum grounding/bonding conductors have location, termination, corrosion and proximity-to-earth restrictions. Verify NEC 250.64(A), 250.120(B), the installation environment and equipment listing.');
 if(p.mode==='egc'){
  if(!nums(p,['ocpd'])||Number(p.ocpd)<=0||Number(p.ocpd)>4000)return fail('Equipment grounding requires the actual upstream OCPD rating/setting greater than 0 A and no more than 4,000 A.',groundRefs);
  if(!['none','proportional'].includes(p.upsize))return fail('Select base table size or proportional nonthermal phase-conductor upsizing.',groundRefs);
  const ocpd=Number(p.ocpd),row=equipmentGroundTable.find(r=>ocpd<=r[0]),base=row[p.groundMaterial==='copper'?1:2];
  let size=base,ratio=1,requiredCM=cm(base);
  const steps=[`Table 250.122: ${ocpd} A upstream device is within the ${row[0]} A “not exceeding” row, giving ${wire(base)} ${metal}. No interpolation.`];
  if(p.upsize==='proportional'){
   const original=cm(p.minimumPhaseSize),actual=cm(p.installedPhaseSize);
   if(!original||!actual||actual<original)return fail('Select valid minimum and installed phase-conductor sizes; the installed conductor cannot be smaller than the minimum.',groundRefs);
   ratio=actual/original;requiredCM*=ratio;const selected=groundingSizes.find(w=>w.cm*original>=cm(base)*actual);
   if(!selected)return fail('The proportionally increased EGC exceeds the supported 2,000 kcmil size list.',groundRefs);
   size=selected.size;steps.push(`250.122(B), same-material phase-conductor increase for a nonthermal reason: ${actual} / ${original} = ${fmt(ratio)}. Base EGC ${cm(base)} CM × ratio = ${fmt(requiredCM)} CM; round UP by conductor area to ${wire(size)} ${metal}.`);
   warnings.push('The proportional method assumes the entered minimum is the actual ampacity-sufficient phase conductor before a voltage-drop or other nonthermal increase, with the same phase-conductor material. Thermal correction/adjustment alone is not this increase. Do not mix material changes into the area ratio.');
  }
  warnings.push('This table result does not size service main/system/supply-side bonding jumpers or a grounding electrode conductor. Parallel raceways generally require a full-size EGC in each raceway; special motor, tap and cable rules and the phase-conductor cap are not automatically applied.');
  return make([{label:'Equipment grounding conductor',value:`${wire(size)} ${metal}`},{label:'Base Table 250.122 size',value:`${wire(base)} ${metal}`},{label:'Upstream OCPD',value:ocpd,unit:'A'},{label:'EGC area multiplier',value:fmt(ratio)},{label:'Required EGC area before rounding',value:fmt(requiredCM),unit:'cmil'}],steps,warnings,groundRefs,{groundingData:{size,baseSize:base,requiredCM}});
 }
 if(!['copper','aluminum'].includes(p.phaseMaterial)||!cm(p.phaseSize)||!nums(p,['parallelSets']))return fail('Select a supported phase-conductor material/size and a whole-number parallel-set count.',groundRefs);
 const sets=Number(p.parallelSets),phaseCM=cm(p.phaseSize);
 if(!Number.isInteger(sets)||sets<1||sets>20)return fail('Enter 1–20 equal parallel phase conductors. Sum corresponding conductors in one phase, not all phases.',groundRefs);
 if(sets>1&&phaseCM<105600)return fail('The supported parallel-conductor model requires 1/0 AWG or larger per phase conductor.',groundRefs);
 if(p.phaseMaterial==='aluminum'&&p.phaseSize==='14')return fail('14 AWG aluminum supply conductors are outside the supported model.',groundRefs);
 const equivalent=sets*phaseCM,inputColumn=p.phaseMaterial==='copper'?0:1,row=gecRows.find(r=>equivalent<=r[inputColumn]),base=row[outputColumn];
 let size=base;
 const steps=[`Equivalent largest phase area = ${sets} × ${phaseCM} CM = ${equivalent} CM (${fmt(equivalent/1000)} kcmil). Parallel equivalent area counts one corresponding phase, not the sum of all phase conductors.`];
 if(p.mode==='bonding'){
  if(!['common','individual'].includes(p.bondingScope))return fail('Choose a main/system/common jumper or an individual supply-side jumper for one raceway.',groundRefs);
  const basis=p.bondingScope==='individual'?phaseCM:equivalent,chosen=gecRows.find(r=>basis<=r[inputColumn]),large=basis>(p.phaseMaterial==='copper'?1100000:1750000);
  if(large){
   if(p.phaseMaterial!==p.groundMaterial)return fail('Above 1,100 kcmil Cu / 1,750 kcmil Al, mixed-material bonding requires an equivalent-ampacity conversion under Table 250.102(C)(1), Note 2. That conversion is outside this tool; no jumper is selected.',groundRefs);
   const selected=groundingSizes.find(w=>w.cm>=basis*.125);if(!selected)return fail('The required bonding jumper exceeds 2,000 kcmil, outside this tool.',groundRefs);size=selected.size;
   steps.push(`Table 250.102(C)(1), Note 1: ${basis} CM × 12.5% = ${fmt(basis*.125)} CM. Select at least ${wire(size)} ${metal}. The 3/0 Cu GEC ceiling does NOT apply to this bonding jumper.`);
  }else{size=chosen[outputColumn];steps.push(`Table 250.102(C)(1): ${basis} CM ${p.phaseMaterial} supply basis gives ${wire(size)} ${metal}. This is the bonding table, not Table 250.66.`);}
  if(p.bondingScope==='individual')steps.push('Individual supply-side jumper: 250.102(C)(2) uses the phase conductor in that one raceway, not the total parallel area. Provide each required jumper.');
  warnings.push('Scope: wire-type main/system/common supply-side jumper, or a separate supply-side jumper per raceway. This is not a neutral load calculation, a load-side equipment bonding jumper, water/gas piping bonding, or permission to bond neutral and ground at downstream panels. Listed factory bonding means must follow their listing.');
  return make([{label:'Bonding jumper',value:`${wire(size)} ${metal}`},{label:'Bonding calculation basis',value:fmt(basis/1000),unit:'kcmil'},{label:'Applied rule',value:large?'250.102(C)(1) · 12.5% area':'Table 250.102(C)(1)'}],steps,warnings,groundRefs,{groundingData:{size,equivalentCM:equivalent,basisCM:basis}});
 }
 if(!['general','rod','concrete'].includes(p.electrode))return fail('Choose general electrode system, rod/pipe/plate-only segment, or concrete-encased-only segment.',groundRefs);
 steps.push(`Table 250.66, ${p.phaseMaterial} supply column: basic GEC = ${wire(base)} ${metal}.`);
 if(p.electrode!=='general'){
  if(!yes(p.electrodeOnlyConfirmed))return fail('Confirm this segment connects only to the selected electrode type and does not continue to an electrode requiring a larger conductor before applying an electrode-specific cap.',groundRefs);
  if(p.electrode==='concrete'&&p.groundMaterial!=='copper')return fail('The concrete-encased-electrode cap is modeled for copper only; aluminum contact with concrete/earth is outside this tool.',groundRefs);
  const cap=p.electrode==='rod'?(p.groundMaterial==='copper'?'6':'4'):'4';
  if(cm(size)>cm(cap))size=cap;
  steps.push(`250.66(${p.electrode==='rod'?'A':'B'}): this verified electrode-only segment need not exceed ${wire(cap)} ${metal}. The cap never increases a smaller table size.`);
 }
 warnings.push('Table 250.66 sizes the GEC, not every bonding conductor. Main/system/supply-side jumpers use 250.102(C)(1); EGCs use 250.122. Ground-ring caps, multiple service disconnect arrangements, common GEC taps and electrode-to-electrode networks are outside this calculation.');
 return make([{label:'Grounding electrode conductor',value:`${wire(size)} ${metal}`},{label:'Base Table 250.66 size',value:`${wire(base)} ${metal}`},{label:'Equivalent phase-conductor area',value:fmt(equivalent/1000),unit:'kcmil'}],steps,warnings,groundRefs,{groundingData:{size,baseSize:base,equivalentCM:equivalent}});
}

export const commercialOccupancies={office:{label:'Office / bank',lighting:1.3},retail:{label:'Retail / store',lighting:1.9},warehouse:{label:'Warehouse (storage)',lighting:1.2}};
const loadRefs=[expansionSources.load,expansionSources.loadResearch,expansionSources.loadHeating,expansionSources.motor,expansionSources.service];
export function load(p){
 const keys=['area','connectedLightingVA','receptacleVA','otherNoncontinuousVA','otherContinuousVA','motorVA','largestMotorVA','heatingVA','coolingVA','minimumHeatingCircuitAmps','voltage'];
 if(!nums(p,keys)||keys.some(k=>Number(p[k])<0))return fail('Enter a finite, nonnegative value for every load category, floor area, heating branch minimum and voltage.',loadRefs);
 if(!Object.hasOwn(commercialOccupancies,p.occupancy))return fail('Choose a supported office, retail or storage-warehouse occupancy. Other occupancy demand rules are outside this calculator.',loadRefs);
 const n=Object.fromEntries(keys.map(k=>[k,Number(p[k])])),phase=String(p.phase);
 if(!['1','3'].includes(phase)||n.voltage<=0||n.voltage>1000||n.area<=0)return fail('Enter positive floor area and voltage no greater than 1,000 V; select single-phase or balanced three-phase.',loadRefs);
 if(!['simultaneous','noncoincident'].includes(p.hvacMode))return fail('Select simultaneous heating/cooling or verified noncoincident operation.',loadRefs);
 if(p.hvacMode==='noncoincident'&&n.heatingVA>0&&n.coolingVA>0&&!yes(p.noncoincidentConfirmed))return fail('Confirm the heating and cooling loads cannot normally operate together before omitting either load.',loadRefs);
 if(n.largestMotorVA>n.motorVA||(n.motorVA>0&&n.largestMotorVA<=0))return fail('Largest general motor must be greater than zero when general motors are present, and cannot exceed their total. Exclude the separately entered cooling motor from both fields.',loadRefs);
 if(n.heatingVA>0&&n.minimumHeatingCircuitAmps<=0)return fail('For fixed electric heating, enter the largest supplied heating branch-circuit rating for the 220.51 feeder/service minimum check.',loadRefs);
 if(n.heatingVA===0&&n.minimumHeatingCircuitAmps!==0)return fail('Set the heating branch minimum to zero when no heating load is entered.',loadRefs);
 const occupancy=commercialOccupancies[p.occupancy],tableLighting=n.area*occupancy.lighting;
 // Selected Table 220.42(A) values already contain their continuous-load allowance.
 const lightingBasis=Math.max(tableLighting,1.25*n.connectedLightingVA);
 const lighting=p.occupancy==='warehouse'?Math.min(lightingBasis,12500)+Math.max(0,lightingBasis-12500)*.5:lightingBasis;
 const receptacleTable=Math.min(n.receptacleVA,10000)+Math.max(0,n.receptacleVA-10000)*.5;
 const receptacles=p.occupancy==='office'?Math.max(receptacleTable,n.area):receptacleTable;
 const continuous=n.otherContinuousVA*1.25,generalMotorAdder=n.largestMotorVA*.25;
 const heatingCase=n.heatingVA+generalMotorAdder,coolingCase=n.coolingVA+.25*Math.max(n.largestMotorVA,n.coolingVA);
 let hvacAndAdder,selectedMode;
 if(p.hvacMode==='simultaneous'){hvacAndAdder=n.heatingVA+n.coolingVA+.25*Math.max(n.largestMotorVA,n.coolingVA);selectedMode='Heating + cooling';}
 else if(heatingCase>=coolingCase){hvacAndAdder=heatingCase;selectedMode='Heating scenario';}
 else {hvacAndAdder=coolingCase;selectedMode='Cooling scenario';}
 const motorAdder=selectedMode==='Heating scenario'?generalMotorAdder:.25*Math.max(n.largestMotorVA,n.coolingVA);
 const total=lighting+receptacles+n.otherNoncontinuousVA+continuous+n.motorVA+hvacAndAdder;
 const divisor=(phase==='3'?Math.sqrt(3):1)*n.voltage,rawCurrent=total/divisor,current=Math.max(rawCurrent,n.minimumHeatingCircuitAmps);
 if(!Number.isFinite(total)||!Number.isFinite(current)||total<=0)return fail('The total load must be positive and within the supported numeric range.',loadRefs);
 const configuration=phase==='3'?'three-phase-4-wire':n.voltage===240?'split-phase-3-wire':'single-phase-2-wire';
 const rows=[
 {label:'General lighting',connectedVA:n.connectedLightingVA,demandVA:lighting,rule:p.occupancy==='warehouse'?'220.42(A), 220.45: first 12,500 VA at 100%; remainder at 50%':'220.42(A), 220.45: 100%'},
 {label:'Eligible receptacles',connectedVA:n.receptacleVA,demandVA:receptacles,rule:p.occupancy==='office'?'220.47 plus 220.43 office floor':'220.47: first 10,000 VA at 100%; remainder at 50%'},
 {label:'Other noncontinuous',connectedVA:n.otherNoncontinuousVA,demandVA:n.otherNoncontinuousVA,rule:'100%'},
 {label:'Other continuous',connectedVA:n.otherContinuousVA,demandVA:continuous,rule:'125%'},
 {label:'General motors',connectedVA:n.motorVA,demandVA:n.motorVA,rule:'220.50 / 430.24: 100% plus separate largest-motor adder'},
 {label:'Selected heating / cooling',connectedVA:n.heatingVA+n.coolingVA,demandVA:hvacAndAdder-motorAdder,rule:selectedMode},
 {label:'Largest operating motor allowance',connectedVA:0,demandVA:motorAdder,rule:'25% added once, within scenario comparison'}
 ];
 return make([
 {label:'Service sizing current',value:current,unit:'A'},
 {label:'Calculated demand load',value:fmt(total),unit:'VA'},
 {label:'Calculated demand',value:fmt(total/1000),unit:'kVA'},
 {label:'General lighting demand',value:fmt(lighting),unit:'VA'},
 {label:'Receptacle demand',value:fmt(receptacles),unit:'VA'},
 {label:'Other continuous load at 125%',value:fmt(continuous),unit:'VA'},
 {label:'Heating / cooling selection',value:selectedMode},
 {label:'Largest-motor adder',value:fmt(motorAdder),unit:'VA'},
 {label:'Heating branch minimum',value:n.minimumHeatingCircuitAmps,unit:'A'},
 {label:'Service handoff basis',value:current>rawCurrent?'Heating branch-circuit minimum controls':'Calculated demand current'}
 ],[
 `General lighting: ${n.area} ft² × ${occupancy.lighting} VA/ft² = ${fmt(tableLighting)} VA Table 220.42(A) minimum. That minimum already includes its 125% allowance; it is not multiplied again. Compare with actual general lighting ${n.connectedLightingVA} × 1.25 = ${fmt(n.connectedLightingVA*1.25)} VA; use ${fmt(lightingBasis)} VA before Table 220.45 demand.`,
 `Table 220.45 lighting: ${p.occupancy==='warehouse'?'storage warehouse first 12,500 VA at 100%, remainder at 50%':'office / retail at 100%'} = ${fmt(lighting)} VA.`,
 `220.47 eligible general receptacles: first 10,000 VA at 100%, remainder at 50% = ${fmt(receptacleTable)} VA.${p.occupancy==='office'?` 220.43 office floor: compare with ${n.area} ft² × 1 VA/ft²; use ${fmt(receptacles)} VA.`:''}`,
 `Other noncontinuous = ${n.otherNoncontinuousVA} VA; other continuous = ${n.otherContinuousVA} × 1.25 = ${fmt(continuous)} VA. General motor base = ${n.motorVA} VA; largest general motor = ${n.largestMotorVA} VA.`,
 `Heating scenario including general-motor adder = ${n.heatingVA} + 25% × ${n.largestMotorVA} = ${fmt(heatingCase)} VA. Cooling scenario = ${n.coolingVA} + 25% × max(${n.largestMotorVA}, ${n.coolingVA}) = ${fmt(coolingCase)} VA. ${p.hvacMode==='noncoincident'?'Compare the adjusted scenarios under 220.60, not the unadjusted HVAC loads.':'Simultaneous operation adds both HVAC loads and one largest-motor adder.'}`,
 `Sum of schedule demand contributions = ${fmt(total)} VA. I = VA / (${phase==='3'?'√3 × ':''}${n.voltage} V) = ${fmt(rawCurrent)} A.`,
 `220.51 heating branch floor = ${n.minimumHeatingCircuitAmps} A. Service-sizing handoff = max(${fmt(rawCurrent)}, ${n.minimumHeatingCircuitAmps}) = ${fmt(current)} A, preserving full precision; no additional 125% is added by the service-conductor tool.`
 ],[
 'Actual general lighting is treated as continuous at 125% before comparison with the table minimum. The Table 220.42(A) minimum already includes its continuous allowance. No automatic energy-code exception or noncontinuous-lighting reduction is taken.',
 'Bounded schedule: one office, retail or storage-warehouse occupancy. Receptacle VA must already meet 220.14(H)/(I); use separate actual equipment loads for dedicated/continuous receptacles. No blanket commercial demand percentage is applied.',
 'Heating is fixed resistance space heating at 100% under 220.51. Cooling is ONE motor/compressor equivalent VA on the service phase/voltage basis, before the 25% motor allowance, using the applicable 430.6 / 440.6 current. Do not enter MCA or a load already multiplied by 125%; multi-motor HVAC, heat pumps with auxiliary heat, and mixed HVAC groups require a separate schedule.',
 'Keep each load in one category only. Add separately calculated show-window/track/sign lighting and all other required equipment loads to the appropriate continuous or noncontinuous category. No EVSE, commercial kitchen, elevator, welder, healthcare, hotel, dwelling or existing-demand special methods are automated.',
 'Single-phase assumes a fully rated two-wire supply or balanced 120/240 V split-phase at 240 V. Three-phase assumes balanced loading and line-to-line voltage. Unbalanced phases, neutral current, harmonics, future capacity, utility requirements and equipment ratings need separate design.',
 ...(p.hvacMode==='noncoincident'&&n.heatingVA>0&&n.coolingVA>0?['Noncoincident operation is a user-confirmed design condition, not verified by this tool. The motor allowance is included before choosing the controlling scenario.']:[]),
 ...(current>rawCurrent?['The largest heating branch rating exceeds the calculated demand current and controls the service handoff.']:[])
 ],loadRefs,{schedule:rows,loadData:{demandVA:total,rawCurrent,serviceCurrent:current,lighting,receptacles,motorAdder},serviceInputs:{load:current,configuration}});
}
