// This module contains no profile data. Imported rows stay in browser storage.
const storageKey='mep-workbench-motor-profile-v1';
const profileVoltages={1:[120,208,277],3:[208,240,480]};
const maxLength=16000;
const validNumber=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;

export function parseMotorProfile(raw){
 if(typeof raw!=='string'||raw.length>maxLength)throw Error('Choose a motor chart JSON file smaller than 16 KB.');
 let input;
 try{input=JSON.parse(raw)}catch{throw Error('This file is not valid JSON.')}
 if(![1,2].includes(input?.version)||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>150)throw Error('Choose a version 1 or 2 motor chart with 1–150 rows.');
 const keys=new Set();
 const rows=input.rows.map(row=>{
  if(!Array.isArray(row)||row.length!==(input.version===1?4:5))throw Error('Each row needs phase, voltage, horsepower, FLA and breaker amps (version 1 assumes single-phase).');
  const [phase,volts,hp,fla,breaker]=input.version===1?[1,...row]:row;
  if(![1,3].includes(phase)||!profileVoltages[phase].includes(volts)||!validNumber(hp,.001,100)||!validNumber(fla,.01,1000)||!validNumber(breaker,1,4000))throw Error('Check the chart voltage, horsepower, FLA and breaker rating.');
  const key=phase+'/'+volts+'/'+hp;if(keys.has(key))throw Error('The chart has duplicate voltage and horsepower rows.');keys.add(key);
  return [phase,volts,hp,fla,breaker];
 });
 return {version:2,rows};
}
export function getMotorProfile(){
 try{const raw=globalThis.localStorage.getItem(storageKey);return raw?parseMotorProfile(raw):null}catch{return null}
}
export function motorProfileVoltageOptions(state,base){
 const phase=Number(state?.phase),profile=state?.device==='inverse'?getMotorProfile():null;
 if(!profile?.rows.some(row=>row[0]===phase))return base;
 const systemLabels=phase===1?{115:120}:{230:240,460:480};
 const options=base.map(([v,label])=>[v,systemLabels[v]?systemLabels[v]+' V system · '+v+' V NEC column':label]);
 return phase===1&&profile.rows.some(row=>row[0]===1&&row[1]===277)?[...options,[277,'277 V · imported chart only']]:options;
}
const minimumRow=()=>({label:'NEC minimum OCPD',value:'Not fixed',statusText:'Must carry motor starting current'});
const review='Verify motor starting, equipment markings, interrupting rating and that the specified breaker rating or setting is available.';
export function motorWithProfile(state,result,profile){
 const voltage=Number(state?.motorVoltage),hp=Number(state?.hp),phase=Number(state?.phase);
 const chartVoltage=(phase===1?{115:120}:{230:240,460:480})[voltage]??voltage;
 const applicable=state?.device==='inverse'&&profileVoltages[phase]?.includes(chartVoltage)&&profile?.rows.some(r=>r[0]===phase);
 const match=applicable?profile.rows.find(r=>r[0]===phase&&r[1]===chartVoltage&&r[2]===hp):null;
 const row=match?.slice(1);

 if(voltage===277&&applicable){
  if(!row)return {...result,error:'No imported 277 V chart row for this horsepower.'};
  return {results:[
   {label:'Recommended OCPD',value:row[3],unit:'A',statusText:'Imported chart · not NEC-verified'},
   {label:'Maximum OCPD',value:'Not modeled',statusText:'No 277 V NEC table column'},
   {label:'Motor FLA',value:row[2],unit:'A',statusText:'Imported chart · not nameplate'},
   minimumRow()
  ],warnings:['277 V results are chart values only. No NEC maximum or conductor sizing is calculated from them. '+review],
  steps:['Exact voltage and horsepower lookup from the browser-local chart. No voltage scaling is used.','NEC 430.52(B): verify the branch device can carry motor starting current. No numerical minimum is calculated.'],
  sources:[...result.sources,{label:'Imported motor chart, stored in this browser'}]};
 }
 if(result.error)return result;
 const prefix=[...result.results.slice(0,2),{label:'Motor FLA',value:result.motorData.flc,unit:'A',statusText:'NEC table current · not nameplate'},minimumRow()];
 const output={...result,results:[...prefix,...result.results.slice(2)],steps:[...result.steps,'NEC 430.52(B): the branch short-circuit and ground-fault device must carry motor starting current. There is no fixed numerical minimum modeled.']};
 if(!applicable)return output;
 let note,rec;
 if(!row)note='No matching row in the imported chart.';
 else if(row[2]!==result.motorData.flc)note='Imported FLA does not match the NEC table current.';
 else if(row[3]>result.motorData.ocpdLimit)note='Imported breaker exceeds the modeled NEC maximum.';
 else{rec=row[3];note='Imported chart · verify motor starting';}
 output.results[0]={label:'Recommended OCPD',value:rec??'None',...(rec?{unit:'A'}:{}),statusText:note};
 output.motorData={...result.motorData,...(rec?{recommendedOcpd:rec}:{})};
 if(!rec)delete output.motorData.recommendedOcpd;
 output.steps=output.steps.filter(step=>!step.startsWith('Recommended OCPD (preliminary):'));
 output.steps.push(row?'Imported chart lookup: '+row[0]+' V, '+row[2]+' A chart FLA and '+row[3]+' A chart breaker. '+note:note);
 output.warnings=result.warnings.map(w=>w.startsWith('Recommended OCPD is a preliminary candidate.')?'The imported chart recommendation is separate from the initial NEC maximum. Starting-related increases are not modeled. '+review:w);
 output.sources=[...result.sources,{label:'Imported motor chart, stored in this browser'}];
 return output;
}
export function bindMotorProfile(form,refresh){
 const profile=getMotorProfile();
 const panel=document.createElement('details');panel.className='input-guidance';
 panel.innerHTML='<summary>Breaker chart · '+(profile?'loaded':'optional')+'</summary><p class="scope-note">Import a JSON chart for single- and three-phase inverse-time breakers. The chart stays in this browser. Saved reports can include the selected row.</p><label for="motor-chart-file">Import breaker chart</label> <input id="motor-chart-file" type="file" accept=".json,application/json"> '+(profile?'<button id="remove-motor-chart" class="button" type="button">Remove chart</button>':'')+'<p role="status"></p>';
 form.before(panel);
 const input=panel.querySelector('input'),status=panel.querySelector('[role=status]');
 input.onchange=async ()=>{
  const file=input.files?.[0];if(!file)return;
  try{if(file.size>maxLength)throw Error('Choose a motor chart JSON file smaller than 16 KB.');const profile=parseMotorProfile(await file.text());globalThis.localStorage.setItem(storageKey,JSON.stringify(profile));refresh();}
  catch(e){status.textContent=e.message||'Could not save the chart in this browser.';}
 };
 const button=panel.querySelector('button');
 if(button)button.onclick=()=>{try{globalThis.localStorage.removeItem(storageKey);refresh();}catch{status.textContent='Could not remove the chart in this browser.';}};
}
