import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRecordStore,createSnapshot,summaryFromSnapshot,downloadBackup,RECORDS_KEY,BACKUP_FORMAT,BACKUP_VERSION,MAX_BACKUP_BYTES,MAX_RECORDS} from './dist/calculation-records.js';
import {createPDF,createProjectPDF,downloadProjectPDF} from './dist/pdf-report.js';

function memory(initial=null) {
  const state={raw:initial,writes:0,quota:false};
  state.store=createRecordStore({getItem:key=>{assert.equal(key,RECORDS_KEY);return state.raw},setItem:(key,value)=>{assert.equal(key,RECORDS_KEY);if(state.quota)throw Error('quota');state.writes++;state.raw=value;}});
  return state;
}
const result={results:[{label:'Frozen exact result',value:1.23456789,displayValue:'1.23',unit:'A'}],steps:['Historical method: √3 × I.'],warnings:['Keep this original installation warning.'],sources:[{label:'Original source authority',url:'https://example.com/code/2020#section-1'}]};
const snapshot=createSnapshot({id:'drop',title:'Historic drop',fields:[],limitations:['Specific old model limitation.']},{voltage:480},result,{projectName:'Original project',calculationName:'Original calculation',generatedAt:'2020-01-02T03:04:05.000Z',appVersion:'2.1.0',codeEdition:'Historical 2020 basis; not a current-code certification'});
const source=memory();
const first=source.store.save(snapshot,{projectName:'North Wing',calculationName:'Panel A'});
const second=source.store.save({...snapshot,moduleId:'service',moduleTitle:'Service review'},{projectName:'South Wing',calculationName:'Panel B'});
const third=source.store.save(snapshot,{projectName:'North Wing',calculationName:'Trashed panel'});
source.store.rename(first.id,{projectName:'North Wing',calculationName:'Panel A renamed'});
source.store.trash(third.id);
const sourceRecords=source.store.list({includeTrashed:true}),backup=source.store.exportBackup(),serialized=JSON.stringify(backup);
assert.equal(backup.format,BACKUP_FORMAT);assert.equal(backup.backupVersion,BACKUP_VERSION);assert.equal(backup.data.schemaVersion,1);assert.equal(backup.data.records.length,3);
assert.equal(backup.data.records.filter(r=>r.trashedAt).length,1);
assert.equal(backup.data.records.find(r=>r.id===first.id).snapshot.calculationName,'Panel A');
const restored=memory();
assert.deepEqual(restored.store.previewImport(serialized),{imported:3,skipped:0,remapped:0,total:3,projects:2,trashed:1,importedTrashed:1,importedProjects:2,idMappings:[],warnings:[]});
assert.equal(restored.raw,null);assert.equal(restored.writes,0);
assert.equal(restored.store.importBackup(serialized).imported,3);assert.equal(restored.writes,1);
assert.deepEqual(restored.store.list({includeTrashed:true}),sourceRecords);
for(const record of sourceRecords) {
  assert.deepEqual(createPDF(restored.store.load(record.id).snapshot),createPDF(record.snapshot));
  assert.equal(summaryFromSnapshot(restored.store.load(record.id).snapshot),summaryFromSnapshot(record.snapshot));
}
const beforeRepeated=restored.raw;
assert.equal(restored.store.importBackup(serialized).skipped,3);assert.equal(restored.writes,1);assert.equal(restored.raw,beforeRepeated);
// Exported data cannot mutate its source, and the raw v1 storage format remains importable.
backup.data.records[0].snapshot.inputs.voltage=999;
assert.equal(source.store.load(backup.data.records[0].id).snapshot.inputs.voltage,480);
const legacy=memory();assert.equal(legacy.store.importBackup(source.raw).imported,3);assert.deepEqual(legacy.store.list({includeTrashed:true}),sourceRecords);
const bom=memory();assert.equal(bom.store.importBackup('\uFEFF'+serialized).imported,3);
const reordered=JSON.parse(serialized);reordered.data.records=reordered.data.records.map(r=>Object.fromEntries(Object.entries(r).reverse()));
assert.equal(restored.store.importBackup(reordered).skipped,3);
const empty=memory();assert.equal(empty.store.importBackup({schemaVersion:1,records:[]}).imported,0);assert.equal(empty.writes,0);
assert.equal(empty.store.exportBackup().data.records.length,0);

// Same-ID conflicts keep both records. Re-import is idempotent, including conflicts.
const conflict=JSON.parse(serialized);conflict.data.records[0].calculationName='Different backed-up name';
const localFrozen=restored.store.load(conflict.data.records[0].id),beforeConflict=restored.writes;
const merged=restored.store.importBackup(conflict);assert.equal(merged.imported,1);assert.equal(merged.skipped,2);assert.equal(merged.remapped,1);assert.equal(merged.warnings.length,1);assert.equal(restored.writes,beforeConflict+1);
assert.deepEqual(restored.store.load(localFrozen.id),localFrozen);
const newRecord=restored.store.load(merged.idMappings[0].to);
assert.equal(newRecord.importSourceId,localFrozen.id);assert.deepEqual(newRecord.snapshot,conflict.data.records[0].snapshot);
assert.notEqual(newRecord.id,localFrozen.id);assert.equal(restored.store.importBackup(conflict).skipped,3);assert.equal(restored.store.list({includeTrashed:true}).length,4);
assert.equal(restored.store.importBackup(restored.store.exportBackup()).skipped,4);

// Imported strings remain data. Unsafe IDs are remapped, never used as HTML IDs.
const malicious=JSON.parse(source.raw);malicious.records=[malicious.records[0]];
malicious.records[0].id='"><img src=x onerror=alert(1)>';
malicious.records[0].projectName='<script>alert("project")</script>';
malicious.records[0].calculationName='</button><script>alert(1)</script>';
malicious.records[0].snapshot.inputs.note='<img src=x onerror=alert(1)>';
const stringStore=memory(),stringImport=stringStore.store.importBackup(malicious),stringRecord=stringStore.store.list({includeTrashed:true})[0];
assert.equal(stringImport.remapped,1);assert.match(stringRecord.id,/^[a-zA-Z0-9_-]+$/);assert.equal(stringRecord.projectName,malicious.records[0].projectName);assert.deepEqual(stringRecord.snapshot,malicious.records[0].snapshot);
assert.equal(stringStore.store.importBackup(malicious).skipped,1);

// Invalid input is all-or-nothing, without even a storage write.
function rejected(input,pattern=/backup|JSON|calculation|Project|Calculation|valid|supported|snapshot/i,store=restored) {
  const before=store.raw,writes=store.writes;assert.throws(()=>store.store.importBackup(input),pattern);assert.equal(store.raw,before);assert.equal(store.writes,writes);
}
rejected('{not JSON');rejected('null');rejected('[]');rejected('{}');rejected({schemaVersion:2,records:[]});rejected({...JSON.parse(serialized),backupVersion:99});rejected({...JSON.parse(serialized),format:'another-app'});
rejected({...JSON.parse(serialized),exportedAt:'bad date'});
for(const alteration of [
  b=>b.data.records.push(structuredClone(b.data.records[0])),
  b=>{b.data.records[0].id=''},b=>{b.data.records[0].id=14},b=>{b.data.records[0].createdAt=null},b=>{b.data.records[0].updatedAt='yesterday'},b=>{delete b.data.records[0].trashedAt},
  b=>{b.data.records[0].trashedAt=false},b=>{b.data.records[0].projectName=''},b=>{b.data.records[0].calculationName='x'.repeat(101)},
  b=>{b.data.records[0].snapshot.result.error='failed'},b=>{b.data.records[0].snapshot.result.results=[]},b=>{b.data.records[0].snapshot.result.steps=[17]},
  b=>{b.data.records[0].snapshot.result.sources=[{label:17}]},b=>{b.data.records[0].snapshot.generatedAt='no'},b=>{b.data.records[0].snapshot.moduleId='bad<script>'},
  b=>{b.data.records[0].snapshot.inputs.n=Infinity},b=>{b.data.records[0].snapshot.inputs.fn=()=>1},b=>{b.data.records[0].snapshot.inputRows=[{label:'x',value:14}]},
  b=>{b.data.records[0].snapshot.inputs.long='x'.repeat(150001)},
  b=>{let value={};for(let i=0;i<30;i++)value={child:value};b.data.records[0].snapshot.inputs.nested=value},
]) {const altered=JSON.parse(serialized);alteration(altered);rejected(altered);}
for(const key of ['__proto__','constructor','prototype']) {
  const bad=JSON.parse(serialized);bad.data.records[0].snapshot.inputs=JSON.parse(`{"${key}":{"polluted":true}}`);rejected(bad,/unsafe JSON/);
}
assert.equal({}.polluted,undefined);
let getterCalls=0;const accessor=JSON.parse(serialized);Object.defineProperty(accessor.data.records[0].snapshot.inputs,'danger',{enumerable:true,get(){getterCalls++;return 'unsafe'}});rejected(accessor,/executable/);assert.equal(getterCalls,0);
const callable=JSON.parse(serialized);callable.toJSON=()=>{getterCalls++;return {}};rejected(callable);assert.equal(getterCalls,0);
const inherited=JSON.parse(serialized);Object.setPrototypeOf(inherited.data.records[0].snapshot.inputs,{bad:true});rejected(inherited,/plain JSON/);
const cycle=JSON.parse(serialized);cycle.extra=cycle;rejected(cycle);
rejected(' '.repeat(MAX_BACKUP_BYTES+1),/20 MiB/);
assert.throws(()=>restored.store.importBackup(serialized,{mode:'replace'}),/cannot be overwritten/);

// Failed writes and damaged local storage are never replaced by an import.
const quota=memory(source.raw);quota.quota=true;
const quotaImport=JSON.parse(serialized);quotaImport.data.records[0].id='new-unique-id';
rejected(quotaImport,/storage.*full/,quota);
const damaged=memory('{bad local JSON');rejected(serialized,/damaged/,damaged);
const future=memory(JSON.stringify({schemaVersion:2,records:[]}));rejected(serialized,/unsupported/,future);
const crowded=JSON.parse(source.raw);crowded.records=Array.from({length:MAX_RECORDS},(_,i)=>({...structuredClone(crowded.records[0]),id:`stored-${i}`}));
const full=memory(JSON.stringify(crowded));
assert.equal(full.store.importBackup({schemaVersion:1,records:[crowded.records[0]]}).skipped,1);assert.equal(full.writes,0);
rejected({schemaVersion:1,records:[{...crowded.records[0],id:'one-too-many'}]},/100-calculation limit/,full);
rejected({schemaVersion:1,records:[...crowded.records,{...crowded.records[0],id:'101'}]},/100-calculation limit/,full);

// New heterogeneous-input snapshots list each physical group accurately.
const boxSnapshot=createSnapshot({id:'box',title:'Box fill',fields:[]},{rows:[{size:'12',conductors:4,grounds:2,yokes:1,terminalBlocks:3,pigtails:2}]},result);
const boxRow=boxSnapshot.inputRows.find(row=>row.label==='Box conductor group 1');
assert.match(boxRow.value,/4 entering\/spliced conductors/);assert.match(boxRow.value,/3 terminal-block assemblies/);assert.match(boxRow.value,/2 internal pigtails/);assert.doesNotMatch(boxRow.value,/undefined/);
const conduitSnapshot=createSnapshot({id:'conduit',title:'Conduit fill',fields:[]},{insulation:'xhhw2',rows:[{size:'12',count:2},{size:'10',count:1,insulation:'thhn'}]},result);
assert.match(conduitSnapshot.inputRows.find(row=>row.label==='Conductor group 1').value,/XHHW-2 \(project default\)/);
assert.match(conduitSnapshot.inputRows.find(row=>row.label==='Conductor group 2').value,/THHN \/ THWN-2 \(row selection\)/);

// A real single PDF object tree spans all selected saved reports and one cover.
const options={generatedAt:'2026-10-24T12:00:00.000Z'};
const frozen=JSON.stringify(sourceRecords),projectPDF=createProjectPDF(' NORTH   WING ',sourceRecords,options),pdf=new TextDecoder().decode(projectPDF);
assert.equal(JSON.stringify(sourceRecords),frozen);assert.deepEqual(projectPDF,createProjectPDF('North Wing',sourceRecords,options));
assert.ok(pdf.startsWith('%PDF-1.4\n'));assert.ok(pdf.endsWith('%%EOF\n'));assert.equal((pdf.match(/\/Type \/Catalog/g)||[]).length,1);
assert.match(pdf,/COMBINED PROJECT REPORT/);assert.match(pdf,/Panel A renamed/);assert.match(pdf,/Original snapshot: North Wing \/ Panel A/);assert.doesNotMatch(pdf,/Trashed panel/);assert.doesNotMatch(pdf,/Panel B/);
assert.match(pdf,/Historical 2020 basis/);assert.match(pdf,/Specific old model limitation/);assert.match(pdf,/Original source authority/);assert.match(pdf,/example.com\/code\/2020/);assert.match(pdf,/Frozen exact result: 1.23 A/);assert.match(pdf,/Historical method: sqrt3/);
const pageCount=Number(pdf.match(/\/Type \/Pages \/Count (\d+)/)[1]);assert.ok(pageCount>=2);assert.equal((pdf.match(/Page \d+ of /g)||[]).length,pageCount);assert.match(pdf,new RegExp(`Page ${pageCount} of ${pageCount}`));
// Verify every xref byte offset points to its advertised indirect object.
const xref=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(xref,xref+4),'xref');
const xrefLines=pdf.slice(xref).split('\n'),objectCount=Number(xrefLines[1].split(' ')[1]);
for(let i=1;i<objectCount;i++) {const offset=Number(xrefLines[i+2].slice(0,10));assert.equal(pdf.slice(offset,offset+`${i} 0 obj`.length),`${i} 0 obj`);}
const withTrash=new TextDecoder().decode(createProjectPDF('North Wing',sourceRecords,{...options,includeTrashed:true}));assert.match(withTrash,/Trashed panel \[TRASHED\]/);assert.match(withTrash,/2 saved calculations included/);assert.ok(Number(withTrash.match(/\/Type \/Pages \/Count (\d+)/)[1])>pageCount);
assert.throws(()=>createProjectPDF('Missing project',sourceRecords,options),/no saved calculations/);
assert.throws(()=>createProjectPDF('North Wing',[...sourceRecords,first],options),/duplicate/);
assert.throws(()=>createProjectPDF('North Wing',sourceRecords,{includeTrashed:'yes'}),/whether/);
assert.throws(()=>createProjectPDF('North Wing',sourceRecords,{generatedAt:'bad'}),/valid compilation/);
const invalidPDFRecords=structuredClone(sourceRecords);invalidPDFRecords.find(r=>r.id===first.id).snapshot.result.results=[];assert.throws(()=>createProjectPDF('North Wing',invalidPDFRecords),/valid calculated/);

const dir=mkdtempSync(join(tmpdir(),'mep-project-report-')),file=join(dir,'combined-project.pdf');writeFileSync(file,projectPDF);
const extracted=spawnSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
if(!extracted.error) {assert.equal(extracted.status,0,extracted.stderr);assert.match(extracted.stdout,/COMBINED PROJECT REPORT/);assert.match(extracted.stdout,/SOURCE REFERENCES/);assert.match(extracted.stdout,/Original source authority/);assert.match(extracted.stdout,/Historical 2020 basis/);}
const info=spawnSync('pdfinfo',[file],{encoding:'utf8'});if(!info.error){assert.equal(info.status,0,info.stderr);assert.match(info.stdout,new RegExp(`Pages:\\s+${pageCount}`));}
// Old snapshots keep their exact legacy PDF output after backup round trip.
const oldSnapshot=JSON.parse(readFileSync(new URL('./legacy-notice-fixture.json',import.meta.url),'utf8')),oldStore=memory(),oldRecord=oldStore.store.save(oldSnapshot);
const oldBytes=createPDF(oldRecord.snapshot),oldRestore=memory();oldRestore.store.importBackup(oldStore.store.exportBackup());assert.deepEqual(createPDF(oldRestore.store.load(oldRecord.id).snapshot),oldBytes);
// Long sections paginate without dropping sources, and 100-item covers overflow safely.
const longRecords=Array.from({length:100},(_,index)=>({...structuredClone(first),id:`long-${index}`,calculationName:`Project calculation ${index+1}`}));
longRecords[0].snapshot.result.warnings=Array.from({length:180},(_,i)=>`Review condition ${i+1}: ${'keep all warnings '.repeat(12)}`);
const longBytes=createProjectPDF('North Wing',longRecords,options);writeFileSync(join(dir,'long-project.pdf'),longBytes);
const longExtract=spawnSync('pdftotext',[join(dir,'long-project.pdf'),'-'],{encoding:'utf8'});
if(!longExtract.error){assert.equal(longExtract.status,0,longExtract.stderr);assert.match(longExtract.stdout,/Project calculation 100/);assert.match(longExtract.stdout,/Review condition 180/);assert.equal((longExtract.stdout.match(/SOURCE REFERENCES/g)||[]).length,100);}

// Browser download plumbing sends the actual bytes and revokes object URLs.
const previous={document:globalThis.document,URL:globalThis.URL,setTimeout:globalThis.setTimeout};
const blobs=[],links=[],revoked=[],timers=[];
globalThis.URL={createObjectURL(blob){blobs.push(blob);return `blob:test-${blobs.length}`},revokeObjectURL:url=>revoked.push(url)};
globalThis.document={createElement(){const link={clicks:0,removed:false,click(){this.clicks++},remove(){this.removed=true}};links.push(link);return link},body:{append(link){link.appended=true}}};
globalThis.setTimeout=callback=>{timers.push(callback);return timers.length};
try {
  const jsonDownload=downloadBackup(source.store.exportBackup());assert.match(jsonDownload.filename,/^mep-workbench-backup-.*\.json$/);assert.equal(blobs[0].type,'application/json');assert.deepEqual(JSON.parse(await blobs[0].text()).data.records,JSON.parse(source.raw).records);
  const projectDownload=downloadProjectPDF('North Wing',sourceRecords,options);assert.equal(projectDownload.calculationCount,1);assert.match(projectDownload.filename,/North-Wing-project-report\.pdf/);assert.equal(blobs[1].type,'application/pdf');assert.deepEqual(new Uint8Array(await blobs[1].arrayBuffer()),projectPDF);assert.equal(projectDownload.byteLength,projectPDF.byteLength);
  assert.ok(links.every(link=>link.appended&&link.clicks===1&&link.removed));assert.equal(revoked.length,0);timers.forEach(callback=>callback());assert.deepEqual(revoked,['blob:test-1','blob:test-2']);
} finally {Object.assign(globalThis,previous);}
console.log(`Backup/import and combined project PDF tests passed. PDF QA samples: ${dir}`);
