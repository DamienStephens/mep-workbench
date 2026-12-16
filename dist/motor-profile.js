// Exact breaker-table lookups. NEC ampacity and maximum calculations are separate.
const profileVoltages={1:[120,208,277],3:[208,240,480]};
export const breakerTableRows=Object.freeze([
 [1,120,0.16666666666666666,4.4,10],
 [1,120,0.25,5.8,15],
 [1,120,0.3333333333333333,7.2,15],
 [1,120,0.5,9.8,25],
 [1,120,0.75,13.8,30],
 [1,208,0.16666666666666666,2.4,10],
 [1,208,0.25,3.2,10],
 [1,208,0.3333333333333333,4,10],
 [1,208,0.5,5.4,15],
 [1,208,0.75,7.6,20],
 [1,208,1,8.8,20],
 [1,208,1.5,11,25],
 [1,208,2,13.2,30],
 [1,208,3,18.7,45],
 [1,208,5,30.8,70],
 [1,208,7.5,44,110],
 [1,208,10,55,140],
 [1,277,0.16666666666666666,1.8,10],
 [1,277,0.25,2.4,10],
 [1,277,0.3333333333333333,3,10],
 [1,277,0.5,4.1,10],
 [1,277,0.75,5.7,15],
 [1,277,1,6.6,15],
 [1,277,1.5,8.3,20],
 [1,277,2,10,25],
 [1,277,3,14.1,35],
 [1,277,5,23.1,60],
 [1,277,7.5,33,80],
 [1,277,10,41.3,100],
 [3,208,0.5,2.4,10],
 [3,240,0.5,2.2,10],
 [3,480,0.5,1.1,10],
 [3,208,0.75,3.5,10],
 [3,240,0.75,3.2,10],
 [3,480,0.75,1.6,10],
 [3,208,1,4.6,10],
 [3,240,1,4.2,10],
 [3,480,1,2.1,10],
 [3,208,1.5,6.6,15],
 [3,240,1.5,6,15],
 [3,480,1.5,3,10],
 [3,208,2,7.5,15],
 [3,240,2,6.8,15],
 [3,480,2,3.4,10],
 [3,208,3,10.6,25],
 [3,240,3,9.6,25],
 [3,480,3,4.8,10],
 [3,208,5,16.7,40],
 [3,240,5,15.2,35],
 [3,480,5,7.6,20],
 [3,208,7.5,24.2,60],
 [3,240,7.5,22,50],
 [3,480,7.5,11,25],
 [3,208,10,30.8,80],
 [3,240,10,28,70],
 [3,480,10,14,35],
 [3,208,15,46.2,110],
 [3,240,15,42,100],
 [3,480,15,21,50],
 [3,208,20,59.4,150],
 [3,240,20,54,125],
 [3,480,20,27,70],
 [3,208,25,74.8,175],
 [3,240,25,68,175],
 [3,480,25,34,80],
 [3,208,30,88,225],
 [3,240,30,80,200],
 [3,480,30,40,100],
 [3,208,40,114,250],
 [3,240,40,104,250],
 [3,480,40,52,125],
 [3,208,50,143,350],
 [3,240,50,130,300],
 [3,480,50,65,150],
 [3,208,60,169,400],
 [3,240,60,154,350],
 [3,480,60,77,175],
 [3,208,75,211,500],
 [3,240,75,192,450],
 [3,480,75,96,225],
 [3,208,100,273,700],
 [3,240,100,248,600],
 [3,480,100,124,300]
].map(Object.freeze));
export function motorProfileVoltageOptions(state,base){
 const phase=Number(state?.phase),profile=state?.device==='inverse'?breakerTableRows:null;
 if(!profile?.some(row=>row[0]===phase))return base;
 const systemLabels=phase===1?{115:120}:{230:240,460:480};
 const options=base.map(([v,label])=>[v,systemLabels[v]?systemLabels[v]+' V system · '+v+' V NEC column':label]);
 return phase===1&&profile.some(row=>row[0]===1&&row[1]===277)?[...options,[277,'277 V · breaker table only']]:options;
}
const minimumRow=()=>({label:'NEC minimum OCPD',value:'Not fixed',statusText:'Must carry motor starting current'});
const review='Verify motor starting, equipment markings, interrupting rating and that the specified breaker rating or setting is available.';
export function motorWithProfile(state,result){
 const profile=breakerTableRows;
 const voltage=Number(state?.motorVoltage),hp=Number(state?.hp),phase=Number(state?.phase);
 const chartVoltage=(phase===1?{115:120}:{230:240,460:480})[voltage]??voltage;
 const applicable=state?.device==='inverse'&&profileVoltages[phase]?.includes(chartVoltage)&&profile?.some(r=>r[0]===phase);
 const match=applicable?profile.find(r=>r[0]===phase&&r[1]===chartVoltage&&r[2]===hp):null;
 const row=match?.slice(1);

 if(voltage===277&&applicable){
  if(!row)return {...result,error:'No 277 V breaker table row for this horsepower.'};
  return {results:[
   {label:'Recommended OCPD',value:row[3],unit:'A',statusText:'Breaker table · not NEC-verified'},
   {label:'NEC maximum OCPD',value:'Not modeled',statusText:'No 277 V NEC table column'},
   {label:'Motor FLA (table)',value:row[2],unit:'A',statusText:'Breaker table · not nameplate'},
   minimumRow()
  ],warnings:['277 V results are chart values only. No NEC maximum or conductor sizing is calculated from them. '+review],
  steps:['Exact voltage and horsepower lookup from the breaker reference table. No voltage scaling is used.','NEC 430.52(B): verify the branch device can carry motor starting current. No numerical minimum is calculated.'],
  sources:[...result.sources,{label:'Motor breaker reference table'}]};
 }
 if(result.error)return result;
 const prefix=[result.results[0],{...result.results[1],label:'NEC maximum OCPD',statusText:'Initial NEC limit'},{label:'NEC motor FLA',value:result.motorData.flc,unit:'A',statusText:'NEC table current · not nameplate'},minimumRow()];
 const output={...result,results:[...prefix,...result.results.slice(2)],steps:[...result.steps,'NEC 430.52(B): the branch short-circuit and ground-fault device must carry motor starting current. There is no fixed numerical minimum modeled.']};
 if(!applicable)return output;
 let note,rec;
 if(!row)note='No matching row in the breaker table.';
 else if(row[2]!==result.motorData.flc)note='Breaker-table FLA does not match the NEC table current.';
 else if(row[3]>result.motorData.ocpdLimit)note='Breaker-table size exceeds the modeled NEC maximum.';
 else{rec=row[3];note='Breaker table · verify motor starting';}
 output.results[0]={label:'Recommended OCPD',value:rec??'None',...(rec?{unit:'A'}:{}),statusText:note};
 output.motorData={...result.motorData,...(rec?{recommendedOcpd:rec}:{})};
 if(!rec)delete output.motorData.recommendedOcpd;
 output.steps=output.steps.filter(step=>!step.startsWith('Recommended OCPD (preliminary):'));
 output.steps.push(row?'Breaker table lookup: '+row[0]+' V, '+row[2]+' A chart FLA and '+row[3]+' A chart breaker. '+note:note);
 output.warnings=result.warnings.map(w=>w.startsWith('Recommended OCPD is a preliminary candidate.')?'The breaker table recommendation is separate from the initial NEC maximum. Starting-related increases are not modeled. '+review:w);
 output.sources=[...result.sources,{label:'Motor breaker reference table'}];
 return output;
}
