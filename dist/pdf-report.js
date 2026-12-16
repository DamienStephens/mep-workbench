import { summaryFromSnapshot, engineeringReviewNote, projectKey, MAX_RECORDS, CURRENT_APP_VERSION } from './calculation-records.js?v=2.15.7';
// A dependency-free PDF 1.4 writer. ASCII output keeps xref byte offsets exact.
// No network requests, uploaded data, mutable shared buffers or print dialog.
export function pdfText(value) {
  return String(value??'').replace(/√/g,'sqrt').replace(/×/g,' x ').replace(/÷/g,' / ').replace(/Ω/g,'ohm').replace(/°/g,' deg ').replace(/²/g,'^2').replace(/³/g,'^3').replace(/¼/g,'1/4').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/→/g,' -> ').replace(/[–—−]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/·/g,' ').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e\n]/g,'?');
}
const widths=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const measure=(text,size)=>[...text].reduce((n,c)=>n+(widths[c.charCodeAt(0)-32]||600),0)*size/1000;
const escape=text=>text.replace(/([\\()])/g,'\\$1');
function wrap(text,maxWidth,size,normalize=pdfText) {
  const lines=[];
  for(const paragraph of normalize(text).split('\n')) {
    let line='';
    for(const word of paragraph.split(/\s+/).filter(Boolean)) {
      if(line && measure(line+' '+word,size)>maxWidth){lines.push(line);line='';}
      let part='';
      for(const char of word) {
        if(measure(part+char,size)>maxWidth){if(line){lines.push(line);line='';}lines.push(part);part='';}
        part+=char;
      }
      line+=(line?' ':'')+part;
    }
    lines.push(line);
  }
  return lines;
}
function snapshotPages(snapshot) {
  summaryFromSnapshot(snapshot); // Shared full validation; a failed calculation cannot be exported.
  const s=snapshot,pages=[];let ops=[],y=0;
  // Historical PDFs preserve their original sqrt3 spelling and byte layout.
  const version=s.appVersion.match(/^(\d+)\.(\d+)(?:\.|$)/);
  const exactRoots=version&&(Number(version[1])>2||(Number(version[1])===2&&Number(version[2])>=5));
  const reportText=value=>pdfText(exactRoots?String(value??'').replace(/√3/g,'sqrt(3)'):value);
  const emit=(text,x,top,size=10,bold=false)=>ops.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${top} Tm (${escape(reportText(text))}) Tj ET`);
  const rule=top=>ops.push(`0.78 G 48 ${top} m 564 ${top} l S 0 G`);
  function newPage(){if(ops.length)pages.push(ops);ops=[];emit('MEP WORKBENCH',48,752,11,true);emit('ELECTRICAL CALCULATION REPORT',339,752,9);rule(739);y=719;}
  function ensure(height){if(y-height<61)newPage();}
  function text(value,{size=10,bold=false,indent=0,gap=5}={}){
    const lines=wrap(value,516-indent,size,reportText),leading=size*1.4;
    for(const line of lines){ensure(leading);emit(line,48+indent,y,size,bold);y-=leading;}
    y-=gap;
  }
  function heading(title){ensure(47);y-=9;text(title.toUpperCase(),{size:10,bold:true,gap:7});}
  function rows(items,results=false){for(const r of items)text(`${r.label}: ${results?(r.displayValue??r.value):r.value}${r.unit?' '+r.unit:''}`,{gap:4});}
  newPage();
  text(s.moduleTitle,{size:20,bold:true,gap:9});
  text(`Project: ${s.projectName}`,{size:11,bold:true});
  text(`Calculation: ${s.calculationName}`,{size:11});
  text(`Generated: ${s.generatedAt} | Application: ${s.appVersion}`,{size:9});
  if(s.recordId){text(`Saved record: ${s.recordId}`,{size:9});text(`Saved: ${s.savedAt}`,{size:9});}
  text(`Code basis: ${s.codeEdition}`,{size:9,gap:8});
  const reviewNote=engineeringReviewNote(s.appVersion);
  text('Design aid. Verify the adopted code, site conditions and equipment listings before use.',{size:9});
  if(reviewNote) text(reviewNote,{size:9});
  heading('Inputs'); rows(s.inputRows);
  // Use snapshot-owned display text only; do not reinterpret legacy reports.
  heading('Results'); rows(s.result.results,true);
  if(s.moduleId==='conductor'&&!s.result.results.some(r=>r.label==='Estimated voltage drop')) text('Voltage drop is not calculated for this snapshot; check the actual circuit separately.',{size:9});
  if(s.moduleId==='service') text(`Service neutral, grounding, bonding and conduit fill are not calculated; separate design is required.${s.result.results.some(r=>r.label==='Estimated voltage drop')?'':' Voltage drop is not calculated for this snapshot.'}`,{size:9});
  heading('Calculation method');s.result.steps.forEach((v,i)=>text(`${i+1}. ${v}`,{size:9.5,gap:6}));
  heading('Assumptions, warnings & scope');[...new Set([...s.result.warnings,...s.limitations])].forEach(v=>text(`- ${v}`,{size:9.5,gap:7}));
  heading('Source references');s.result.sources.forEach((v,i)=>{ensure(Math.min(100,wrap(`${i+1}. ${v.label}`,516,9.5,reportText).length*13.3+30));text(`${i+1}. ${v.label}`,{size:9.5,gap:2});if(v.url)text(v.url,{size:8.5,gap:9});});
  pages.push(ops);
  return {pages,reportText};
}
function encodePDF(pages,s,reportText=pdfText) {
  let ops;
  const emit=(text,x,top,size=10,bold=false)=>ops.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${top} Tm (${escape(reportText(text))}) Tj ET`);
  const rule=top=>ops.push(`0.78 G 48 ${top} m 564 ${top} l S 0 G`);
  pages.forEach((commands,i)=>{ops=commands;rule(49);emit('For qualified review; not a permit, approval or installation certification.',48,34,8);emit(`Page ${i+1} of ${pages.length}`,499,34,8);});
  const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const kids=[];
  for(const commands of pages){const pageId=objects.length,streamId=pageId+1;kids.push(`${pageId} 0 R`);objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`);const stream=commands.join('\n');objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);}
  objects[2]=`<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(' ')}] >>`;
  const infoId=objects.length;
  objects.push(`<< /Title (${escape(reportText(s.calculationName+' - '+s.moduleTitle))}) /Author (MEP Workbench) /Subject (${escape(reportText(s.projectName))}) /Creator (MEP Workbench ${escape(reportText(s.appVersion))}) >>`);
  let pdf='%PDF-1.4\n',offsets=[0];
  for(let i=1;i<objects.length;i++){offsets.push(pdf.length);pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`;}
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
export function createPDF(snapshot) {
  const {pages,reportText}=snapshotPages(snapshot);
  return encodePDF(pages,snapshot,reportText);
}

function selectedProjectRecords(projectName,records,{includeTrashed=false}={}) {
  const key=projectKey(projectName);
  if(typeof includeTrashed!=='boolean') throw Error('Choose whether to include trashed calculations.');
  if(!Array.isArray(records)||records.length>MAX_RECORDS) throw Error(`Choose up to ${MAX_RECORDS} saved calculations for a project report.`);
  const ids=new Set(),selected=[];let excludedTrashed=0;
  for(const record of records) {
    if(!record||typeof record!=='object'||typeof record.projectName!=='string') throw Error('A project report requires saved calculation records.');
    if(projectKey(record.projectName)!==key) continue;
    if(typeof record.id!=='string'||!record.id||ids.has(record.id)||typeof record.calculationName!=='string'||!record.calculationName.trim()||record.calculationName.length>100||typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt))||(record.trashedAt!==null&&(typeof record.trashedAt!=='string'||!Number.isFinite(Date.parse(record.trashedAt))))) throw Error('This project contains an invalid or duplicate saved calculation.');
    ids.add(record.id);
    if(record.trashedAt&&!includeTrashed) {excludedTrashed++;continue;}
    summaryFromSnapshot(record.snapshot);
    selected.push(record);
  }
  if(!selected.length) throw Error('This project has no saved calculations to export. Trashed calculations are excluded unless requested.');
  return {selected,excludedTrashed};
}
function projectCoverPages(projectName,records,generatedAt,excludedTrashed) {
  const pages=[];let ops=[],y;
  const emit=(value,x,top,size=10,bold=false)=>ops.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${top} Tm (${escape(pdfText(value))}) Tj ET`);
  function newPage() {
    if(ops.length) pages.push(ops);ops=[];
    emit('MEP WORKBENCH',48,752,11,true);emit('COMBINED PROJECT REPORT',365,752,9);
    ops.push('0.78 G 48 739 m 564 739 l S 0 G');y=719;
  }
  function text(value,{size=10,bold=false,gap=6}={}) {
    for(const line of wrap(value,516,size)) {if(y-size*1.4<61)newPage();emit(line,48,y,size,bold);y-=size*1.4;}
    y-=gap;
  }
  newPage();text('Project calculation report',{size:20,bold:true,gap:10});
  text(`Project: ${projectName}`,{size:13,bold:true});
  text(`Compiled: ${generatedAt} | Report application: ${CURRENT_APP_VERSION}`,{size:9});
  const trashCount=records.filter(record=>record.trashedAt).length;
  text(`${records.length} saved calculation${records.length===1?'':'s'} included${trashCount?` (${trashCount} from trash)`:''}. ${excludedTrashed} trashed calculation${excludedTrashed===1?'':'s'} excluded.`,{size:9,gap:10});
  text('Saved results are reproduced without recalculation. Each calculation retains its original application version, code basis, inputs, output precision, methods, source references, warnings and scope.',{size:10});
  text('Calculations are grouped by their current library project. The contents below use current library names; individual reports retain the names recorded with their original snapshots.',{size:9});
  text('This compilation does not establish compatibility, coordination or compliance across calculations. Verify the adopted code, site conditions, equipment listings and all design assumptions. Not a substitute for electrical engineer or electrician judgement.',{size:9,gap:14});
  text('CONTENTS',{size:11,bold:true,gap:8});
  records.forEach((record,index)=>{
    if(y<130)newPage();
    text(`${index+1}. ${record.calculationName}${record.trashedAt?' [TRASHED]':''}`,{size:10,bold:true,gap:3});
    text(`${record.snapshot.moduleTitle} | v${record.snapshot.appVersion} | Generated ${record.snapshot.generatedAt}`,{size:9,gap:3});
    if(record.snapshot.projectName!==record.projectName||record.snapshot.calculationName!==record.calculationName) text(`Original snapshot: ${record.snapshot.projectName} / ${record.snapshot.calculationName}`,{size:9,gap:3});
    text(`Library record: ${record.id}`,{size:8,gap:9});
  });
  pages.push(ops);return pages;
}
export function createProjectPDF(projectName,records,options={}) {
  const {selected,excludedTrashed}=selectedProjectRecords(projectName,records,options);
  const generatedAt=options.generatedAt??new Date().toISOString();
  if(typeof generatedAt!=='string'||!Number.isFinite(Date.parse(generatedAt))) throw Error('A valid compilation date is required.');
  const label=selected[0].projectName.trim().replace(/\s+/g,' ');
  const pages=projectCoverPages(label,selected,generatedAt,excludedTrashed);
  // Use each snapshot's own historical text normalizer. Footers are appended
  // only after all sections are collected, so numbering spans the whole PDF.
  for(const record of selected) pages.push(...snapshotPages(record.snapshot).pages);
  return encodePDF(pages,{projectName:label,calculationName:label,moduleTitle:'Combined project report',appVersion:CURRENT_APP_VERSION});
}
export function downloadProjectPDF(projectName,records,options={}) {
  const {selected}=selectedProjectRecords(projectName,records,options),bytes=createProjectPDF(projectName,records,options);
  if(!globalThis.document||!globalThis.URL?.createObjectURL) throw Error('PDF download is unavailable in this browser.');
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),link=document.createElement('a');
  link.href=url;link.download=`${pdfText(selected[0].projectName).replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,85)||'project'}-project-report.pdf`;link.hidden=true;
  try {document.body.append(link);link.click();} finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  return {filename:link.download,byteLength:bytes.byteLength,calculationCount:selected.length};
}
export function downloadPDF(snapshot) {
  const bytes=createPDF(snapshot);
  if(!globalThis.document || !globalThis.URL?.createObjectURL)throw Error('PDF download is unavailable in this browser. Copy the summary instead.');
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const link=document.createElement('a');link.href=url;link.download=`${pdfText(snapshot.projectName+'-'+snapshot.calculationName).replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,100)||'calculation'}.pdf`;link.hidden=true;document.body.append(link);
  try {link.click();} finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  return {filename:link.download,byteLength:bytes.byteLength};
}
