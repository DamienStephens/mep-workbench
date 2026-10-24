# Browser backups and combined project reports

## User behavior

- **Export all saved calculations** downloads one JSON file containing every saved record, including trash, project/calculation labels, dates, raw inputs, frozen result text, application/code versions, methods, limitations, warnings and source references.
- **Import saved calculations** merges a backup into this browser. It never deletes or overwrites existing records. Identical records are skipped. Conflicting or unsafe record IDs receive new local IDs; the historical snapshot, including its original saved ID, is not rewritten.
- Re-importing the same backup does not create another copy of already imported records, even when an earlier import remapped their IDs.
- Import is validated completely before one storage write. Bad JSON, unsupported versions, duplicate IDs, malformed records, dangerous JSON keys, cycles/accessors, excessive depth/size, record-count overflow and blocked/full browser storage fail without replacing existing data.
- The limit remains **100 saved calculations, including trash**, and each frozen snapshot remains subject to the existing 150,000-character limit. A JSON backup is limited to **20 MiB**. Dashboard favorites, recent-use history, live unsaved inputs and theme preferences are not part of the calculation backup.
- JSON files are not encrypted. They can contain private project names and engineering inputs/results; keep them somewhere appropriate. Export/import does not contact a server.
- A **project PDF** is one actual multi-page PDF, not a print dialog or a collection of separate files. It has a project cover/contents list followed by every selected saved calculation, with consecutive page numbers across the whole file. Trash is excluded by default.
- The combined PDF does not recalculate, modernize or silently reformat historical snapshots. Every section retains its original code basis, application version, method, precision, warnings, limitations and source references. The cover uses current library names and explains any difference from original snapshot names. Compilation does not establish cross-calculation compatibility or code compliance.

## JavaScript API

From `dist/calculation-records.js`:

```js
const store = createRecordStore();
const backup = store.exportBackup(); // A detached JSON-safe object, including trash.
downloadBackup(backup);              // Downloads a compact UTF-8 .json file.

const summary = store.previewImport(fileText); // No storage write.
const imported = store.importBackup(fileText); // One atomic, merge-only write.
```

Import and preview also accept a plain JSON object. Both accept an optional `{mode: 'merge'}` argument; no replace mode exists. They accept the new envelope below as well as original raw v1 storage data (`{schemaVersion: 1, records: [...]}`). The importer does not reinterpret or migrate old calculator-input schemas.

```js
{
  format: 'mep-workbench-backup',
  backupVersion: 1,
  exportedAt: '2026-10-24T12:00:00.000Z',
  appVersion: '2.15.0',
  data: { schemaVersion: 1, records: [/* all records */] }
}
```

Summary fields:

- `imported`, `skipped`, `remapped`: counts for this operation.
- `total`, `projects`, `trashed`: counts in the merged library, including existing data.
- `importedTrashed`, `importedProjects`: counts among newly added records.
- `idMappings`: `{from, to}` entries for remapped IDs.
- `warnings`: explanatory messages, currently for remapped IDs.

`BACKUP_FORMAT`, `BACKUP_VERSION` and `MAX_BACKUP_BYTES` are exported. Use the byte limit before reading an uploaded file, and escape all user-provided labels if rendering HTML. Import preview counts are informational; import validates against the latest storage again.

From `dist/pdf-report.js`:

```js
const records = store.list({includeTrashed: true});
const bytes = createProjectPDF('North Wing', records);
const downloaded = downloadProjectPDF('North Wing', records);
// downloaded = { filename, byteLength, calculationCount }
```

Both project-PDF functions accept `{includeTrashed: false, generatedAt: ISODateString}` as an optional third argument. `generatedAt` defaults to the current time. Project matching follows the existing spacing/case-insensitive `projectKey` behavior. The input order of selected records is retained. Passing the full saved library allows the cover to state how many trashed project records were excluded. A project with no eligible records produces a clear error rather than an empty PDF.

The existing `createPDF(snapshot)` and `downloadPDF(snapshot)` remain compatible. Refactoring shares the original page-layout machinery and PDF object writer; historical single-report byte hashes remain unchanged.

## Verification

`node backup-project-report-tests.mjs` covers backup round trips, raw-v1 import, trashed/renamed records, immutable old snapshots, exact duplicate detection, safe ID collisions, repeat-import idempotency, malicious strings/keys/accessors/prototypes, malformed data, limits, quota failures, corrupt local storage, download bytes/cleanup, snapshot row descriptions, project filtering, project cover overflow, 100-report PDFs, xref offsets and global page numbering. When available, Poppler validates/extracts the generated PDFs. Existing record, single-PDF and historical hash regressions also pass.
