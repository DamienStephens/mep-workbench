import { motorHpOptions, motorVoltageOptions, groundingSizeOptions, commercialOccupancies } from './expansion-calculators.js?v=2.15.6';
import { motorProfileVoltageOptions } from './motor-profile.js?v=2.15.6';
const number=(key,label,value,unit,extra={})=>({key,label,value,unit,type:'number',min:0,step:'any',...extra});
const select=(key,label,value,options,extra={})=>({key,label,value,type:'select',options,...extra});
const metals=[['copper','Copper (Cu)'],['aluminum','Aluminum (Al)']];
const bool=[[false,'Not confirmed'],[true,'Confirmed']];
const showOverload=s=>Number(s.motorVoltage)!==277&&(s.overloadEnabled===true||s.overloadEnabled==='true');
const egc=s=>s.mode==='egc';
const notEgc=s=>s.mode!=='egc';
export const expansionModules=[
 {id:'motor',title:'Motor circuits',nav:'Motor circuits',description:'Separate table current, branch conductors, short-circuit protection and nameplate overload protection.',tag:'NEC 430 · SINGLE MOTOR',detail:'Size a bounded continuous-duty motor branch circuit. Table FLC is not motor nameplate FLA, and a branch breaker does not replace overload protection.',fields:[
  select('phase','Motor phase','3',[['1','Single-phase AC'],['3','Three-phase squirrel-cage induction']],{full:true}),
  select('hp','Motor horsepower',10,motorHpOptions,{hint:'Exact NEC table rows only. Table 430.248 does not list 1/25, 1/8, 2/3 or 1.25 hp; use equipment documentation and the applicable NEC rule for those motors.'}),
  select('motorVoltage','Rated-motor voltage column',460,s=>motorProfileVoltageOptions(s,motorVoltageOptions(s)),{hint:'Use the rated-motor table column. 230 V covers permitted 220–240 V systems; 460 V covers 440–480 V; 575 V covers 550–600 V. 208 V has its own column.'}),
  select('device','Branch short-circuit / ground-fault device','inverse',[
   ['inverse','Inverse-time circuit breaker · 250%'],['timeDelay','Dual-element time-delay fuse · 175%'],['nonTimeDelay','Nontime-delay fuse · 300%']
  ],{full:true,hint:'The initial NEC maximum is separate from the recommended breaker. Starting-related exceptions and instantaneous-trip devices are not modeled.'}),
  select('material','Branch conductor material','copper',metals),
  select('terminal','Lowest equipment termination rating',75,[[60,'60°C'],[75,'75°C · verified equipment']],{hint:'Use the lowest rating for all connected equipment and terminals. Motor marking and listed termination requirements govern.'}),
  number('ambient','Conductor route ambient',30,'°C',{min:-10,max:80,hint:'90°C-rated THHN/THWN-2, one motor circuit in a raceway, no additional current-carrying conductors. Ambient correction is limited by the selected terminal rating.'}),
  select('overloadEnabled','Optional: separate overload check',false,[[false,'Off · no nameplate FLA needed'],[true,'On · enter nameplate FLA']],{full:true,when:s=>Number(s.motorVoltage)!==277}),
  number('nameplateCurrent','Motor nameplate FLA (overload only)','','A',{min:0.001,max:10000,full:true,when:showOverload,hint:'Use the actual motor nameplate amps. This does not change the branch breaker or conductor calculations.'}),
  select('overloadBasis','Nameplate overload qualification','other115',[
   ['qualified125','Marked SF ≥ 1.15 OR marked rise ≤ 40°C · 125%'],['other115','All other / no qualifying marking · 115%']
  ],{full:true,when:showOverload,hint:'Maximum initial trip-current percentage for a separate overload device, not necessarily the relay dial setting.'})
 ],limitations:[
  'Normal-speed, normal-torque, continuous-duty AC motors only. Single-phase: listed rows from 1/6–10 hp, 115/208/230 V. Three-phase squirrel-cage induction: 1/2–100 hp, 208/230/460/575 V. A change of phase can require a new horsepower and voltage choice.',
  'Single conductor per phase, 90°C insulation, 60°C or verified 75°C equipment; one motor circuit per raceway. No VFD inputs, multispeed, wound-rotor/synchronous, hermetic compressors, intermittent duty, fire pumps, motor feeders or parallel sets.',
  'NEC table current controls branch conductors and initial short-circuit / ground-fault limit. Actual nameplate current controls the separate overload calculation. No overload or OCPD increase for starting difficulty is assumed.',
  'Listed equipment, relay instructions, starting performance, interrupting capacity, available fault current, grounding, voltage drop and raceway fill need independent checks.'
 ]},
 {id:'grounding',title:'Grounding & bonding',nav:'Grounding & bonding',description:'Choose the correct table for an equipment ground, grounding electrode conductor or supply-side bonding jumper.',tag:'NEC 250 · DISTINCT FUNCTIONS',detail:'Equipment grounds, grounding electrode conductors and main/system/supply-side jumpers use different sizing rules. Select the actual function first.',fields:[
  select('mode','Conductor function','egc',[
   ['egc','Equipment grounding conductor · Table 250.122'],['gec','Grounding electrode conductor · Table 250.66'],['bonding','Main / system / supply-side bonding · 250.102(C)(1)']
  ],{full:true}),
  select('groundMaterial','Grounding / bonding conductor material','copper',metals,{full:true,hint:'Verify aluminum location, corrosion, connector and proximity-to-earth restrictions separately. Concrete-encased-electrode caps support copper only.'}),
  number('ocpd','Actual upstream OCPD rating / setting',200,'A',{min:0.001,max:4000,when:egc,hint:'Table 250.122 uses the upstream protective device, not the load current. Supports through 4,000 A, including intermediate settings using the next higher table row.'}),
  select('upsize','Nonthermal phase-conductor upsizing','none',[
   ['none','Base Table 250.122 size only'],['proportional','Apply proportional area increase · 250.122(B)']
  ],{when:egc,full:true,hint:'Use proportional increase for a same-material voltage-drop or other nonthermal increase. Thermal ampacity correction/adjustment by itself is not this increase.'}),
  select('minimumPhaseSize','Minimum ampacity-sufficient phase size','2/0',groundingSizeOptions,{when:s=>egc(s)&&s.upsize==='proportional'}),
  select('installedPhaseSize','Actually installed phase size','4/0',groundingSizeOptions,{when:s=>egc(s)&&s.upsize==='proportional'}),
  select('phaseMaterial','Ungrounded supply conductor material','copper',metals,{when:notEgc}),
  select('phaseSize','Largest ungrounded supply conductor','3/0',groundingSizeOptions,{when:notEgc}),
  number('parallelSets','Equal parallel conductors per phase',1,'sets',{min:1,max:20,step:1,when:notEgc,hint:'Sum corresponding conductors of ONE phase, not all phase conductors. Paralleled supply conductors must be at least 1/0 AWG in this model.'}),
  select('bondingScope','Bonding jumper arrangement','common',[
   ['common','Main / system / common supply-side jumper'],['individual','Individual supply-side jumper for each raceway']
  ],{when:s=>s.mode==='bonding',full:true,hint:'A common jumper uses total equivalent phase area. An individual supply-side jumper uses the conductor in that one raceway. This is not downstream equipment/piping bonding or neutral load sizing.'}),
  select('electrode','Electrode connection scope','general',[
   ['general','General electrode system · no special cap'],['rod','Rod / pipe / plate-only segment'],['concrete','Concrete-encased-only segment · copper']
  ],{when:s=>s.mode==='gec',full:true}),
  select('electrodeOnlyConfirmed','This segment does not continue to another electrode needing a larger conductor',false,bool,{when:s=>s.mode==='gec'&&s.electrode!=='general',full:true,hint:'Required before applying 250.66(A) or (B). A conductor continuing to other electrode types must satisfy the larger applicable requirement.'})
 ],limitations:[
  'EGC: copper/aluminum Table 250.122 through 4,000 A, optionally increased by same-material phase-conductor circular-mil ratio under 250.122(B). Special motor/tap/cable rules, phase-conductor caps and parallel raceway arrangements need separate review.',
  'GEC: Table 250.66 uses the largest ungrounded supply conductor or equivalent parallel phase area. Rod/pipe/plate and copper concrete-encased caps require an explicitly confirmed electrode-only segment. Ground-ring caps, common GEC taps and multi-disconnect layouts are not modeled.',
  'Bonding: Table 250.102(C)(1) and its 12.5% rule, not the Table 250.66 GEC ceiling. Above 1,100 kcmil Cu / 1,750 kcmil Al, only matching supply/jumper metals are supported; mixed metals require an equivalent-ampacity study.',
  'No electrode layout, soil resistance, fault-path clearing-time evaluation, neutral ampacity, downstream neutral-ground bond permission, gas/water piping or lightning protection design. Verify listing, physical protection, materials and installation conditions.'
 ]},
 {id:'load',title:'Commercial load calculation',nav:'Commercial loads',description:'Build a bounded NEC 220 load schedule and carry its final sizing current into service conductor sizing.',tag:'NEC 220 · SERVICE LOAD SCHEDULE',detail:'Office, retail and storage-warehouse schedules with actual receptacle demand rules, continuous loads and heating/cooling scenarios. Each load belongs in one category only.',fields:[
  select('occupancy','Single building occupancy','office',Object.entries(commercialOccupancies).map(([v,x])=>[v,x.label]),{full:true,hint:'This is a bounded standard method, not a generic percentage reduction. Mixed-use, healthcare, hotels, dwellings and other occupancy-specific rules require a separate schedule.'}),
  number('area','Applicable floor area',10000,'ft²',{min:0.001,hint:'Area under 220.5(C). Minimum lighting comes from 220.42(A): office 1.3, retail 1.9, storage warehouse 1.2 VA/ft².'}),
  number('connectedLightingVA','Actual general lighting · continuous',9000,'VA',{hint:'Actual connected general lighting, treated as continuous, before its 125% allowance. The engine compares 125% of this value with the table minimum without multiplying the table minimum again. Exclude track, show-window and sign adders.'}),
  number('receptacleVA','Eligible general receptacle load',18000,'VA',{hint:'Predemand load already calculated under 220.14(H)/(I), commonly 180 VA per single/multiple receptacle yoke where applicable. Continuous or dedicated equipment goes into the separate equipment category. Office 1 VA/ft² minimum applies after receptacle demand.'}),
  number('otherNoncontinuousVA','Other noncontinuous loads',5000,'VA',{hint:'Actual noncontinuous loads at 100%, excluding motors, heating/cooling and loads entered elsewhere. Include all required separately calculated equipment categories.'}),
  number('otherContinuousVA','Other continuous loads',2000,'VA',{hint:'Actual continuous load before 125%. Include applicable separate lighting/sign adders and dedicated continuous equipment. Do not enter already-factored VA.'}),
  number('motorVA','General motors, total',10000,'VA',{hint:'Sum applicable 430.6 table-current equivalent VA on the service phase/voltage basis, before the largest-motor adder. Exclude the separately entered cooling motor.'}),
  number('largestMotorVA','Largest general motor',4000,'VA',{hint:'Largest individual motor within the general motor total. Enter zero only when no general motors are present. No double-counting of the cooling motor.'}),
  number('heatingVA','Fixed resistance space heating',0,'VA',{hint:'Total connected fixed resistance heat at 100% under 220.51. No heat-pump auxiliary-heat combinations. Include all concurrently operating heaters.'}),
  number('coolingVA','Single cooling motor / compressor',0,'VA',{hint:'ONE motor/compressor equivalent VA, from applicable 430.6 / 440.6 current and the service phase/voltage basis, before a 25% allowance. Do not use MCA. Multi-motor HVAC needs a separate schedule.'}),
  select('hvacMode','Heating / cooling operation','simultaneous',[
   ['simultaneous','May operate together · include both'],['noncoincident','Cannot normally operate together · compare scenarios']
  ],{full:true,hint:'Simultaneous is the default. The noncoincident comparison includes the applicable motor allowance before choosing the controlling scenario.'}),
  select('noncoincidentConfirmed','Noncoincident operation is verified',false,bool,{when:s=>s.hvacMode==='noncoincident',full:true,hint:'Confirm the heating and cooling loads cannot normally operate together. Heat pumps plus resistance backup, humidity control or reheat may require simultaneous loads.'}),
  number('minimumHeatingCircuitAmps','Largest heating branch-circuit rating',0,'A',{hint:'Required when heating is nonzero: service current must not fall below this 220.51 minimum. Enter zero if there is no heating. This is a floor, not additional VA.'}),
  select('phase','Service phase','3',[['1','Single-phase / balanced split-phase'],['3','Balanced three-phase']],{full:true}),
  number('voltage','Service voltage',208,'V',{min:0.001,max:1000,hint:'Line-to-line for three-phase; full 240 V for balanced 120/240 V split-phase. A two-wire service uses the actual supplied voltage. Verify phase balance and neutral separately.'})
 ],limitations:[
  'Standard commercial load schedule for one office/bank, retail/store, or storage-warehouse occupancy only. Table 220.42(A) lighting minima include the continuous allowance. General lighting demand uses Table 220.45; receptacle demand uses 220.47, not the pre-2023 section number 220.44.',
  'Office receptacles are the greater of the demanded general receptacle load and 1 VA/ft² under 220.43. Other continuous loads are 125%; noncontinuous loads 100%. Supply actual loads once, without previously applied demand/continuous factors.',
  'General motors use table-current equivalent VA and one largest-motor adder. Cooling is one motor/compressor, not a multi-motor HVAC group; heating is fixed resistance heat. Noncoincident operation is user-confirmed and compares motor-adjusted scenarios.',
  'No automatic track/show-window/sign allowances, EVSE, kitchen, elevator, welder, healthcare, hotel, dwelling, mixed-use, energy-code exception or existing-demand method. Include applicable separately calculated loads, and verify the complete project schedule with a qualified designer.',
  'Service handoff carries unrounded final sizing current, including the heating branch-circuit floor, and a suggested circuit configuration. It does not size the service neutral, grounding or equipment; the service-conductor tool adds no second continuous-load allowance.'
 ]}
];
