'use client';

import { ChangeEvent, useEffect, useRef, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { Edit2, Plus, Search, Trash2, Upload, Users, X } from 'lucide-react';

type RegistryKind = 'members' | 'employees';
type MemberRow = {
  _id: string;
  name: string;
  memberId: string;
  mobileNo: string;
};
type EmployeeRow = {
  _id: string;
  name: string;
  employeeCode: string;
  baseStation: string;
  designation: string;
};
type RegistryRow = MemberRow | EmployeeRow;
type ImportRow = Omit<MemberRow, '_id'> | Omit<EmployeeRow, '_id'>;
type WorkbookSheet = { sheet: string; data: unknown[][] };

const PAGE_SIZE = 50;
const IMPORT_BATCH_SIZE = 300;

const clean = (value: unknown) => String(value ?? '').trim();
const excelText = (value: unknown) => clean(value).replace(/^'/, '');
const headerKey = (value: unknown) =>
  clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const identityKey = (value: unknown) => clean(value).toLocaleUpperCase();

function findHeader(headers: string[], choices: string[]) {
  return headers.findIndex(header => choices.includes(header));
}

function parseSheet(sheet: WorkbookSheet, kind: RegistryKind): ImportRow[] {
  const headerRowIndex = sheet.data.slice(0, 20).findIndex(row => {
    const headers = row.map(headerKey);
    const nameIndex = findHeader(headers, ['name', 'fullname', 'membername', 'employeename']);
    const identityIndex = kind === 'members'
      ? findHeader(headers, ['memberid', 'membershipid', 'memberno'])
      : findHeader(headers, ['ecode', 'employeecode', 'employeeid', 'staffcode']);
    return nameIndex >= 0 && identityIndex >= 0;
  });
  if (headerRowIndex < 0) {
    throw new Error(kind === 'members'
      ? 'Member sheet must contain Name and Member ID columns.'
      : 'Employee sheet must contain Name and E-Code columns.');
  }

  const headers = sheet.data[headerRowIndex].map(headerKey);
  const nameIndex = findHeader(headers, ['name', 'fullname', 'membername', 'employeename']);
  const identityIndex = kind === 'members'
    ? findHeader(headers, ['memberid', 'membershipid', 'memberno'])
    : findHeader(headers, ['ecode', 'employeecode', 'employeeid', 'staffcode']);
  const optionalIndex = kind === 'members'
    ? findHeader(headers, ['mobileno', 'mobile', 'mobilenumber', 'phone', 'phonenumber'])
    : findHeader(headers, ['basestation', 'station', 'location']);
  const designationIndex = kind === 'employees'
    ? findHeader(headers, ['designation', 'position', 'role'])
    : -1;

  const records: ImportRow[] = [];
  const seen = new Set<string>();
  const rowErrors: string[] = [];
  for (let index = headerRowIndex + 1; index < sheet.data.length; index += 1) {
    const row = sheet.data[index];
    const name = clean(row[nameIndex]);
    const identity = excelText(row[identityIndex]);
    if (!name && !identity) continue;
    if (!name || !identity) {
      rowErrors.push(`Row ${index + 1}: name and ${kind === 'members' ? 'member ID' : 'E-Code'} are both required.`);
      continue;
    }

    const normalizedIdentity = identityKey(identity);
    if (seen.has(normalizedIdentity)) {
      rowErrors.push(`Row ${index + 1}: duplicate ID ${identity}.`);
      continue;
    }
    seen.add(normalizedIdentity);

    if (kind === 'members') {
      records.push({
        name,
        memberId: identity,
        mobileNo: optionalIndex >= 0 ? excelText(row[optionalIndex]) : '',
      });
    } else {
      records.push({
        name,
        employeeCode: identity,
        baseStation: optionalIndex >= 0 ? clean(row[optionalIndex]) : '',
        designation: designationIndex >= 0 ? clean(row[designationIndex]) : '',
      });
    }
  }

  if (rowErrors.length) {
    throw new Error(rowErrors.slice(0, 8).join('\n'));
  }
  if (!records.length) throw new Error('No data rows found under the required headers.');
  return records;
}

export default function MembershipRegistryPage() {
  const [kind, setKind] = useState<RegistryKind>('members');
  const [rows, setRows] = useState<RegistryRow[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [queryMs, setQueryMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<RegistryRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    memberId: '',
    mobileNo: '',
    employeeCode: '',
    baseStation: '',
    designation: '',
  });

  const fileInput = useRef<HTMLInputElement>(null);
  const [workbook, setWorkbook] = useState<WorkbookSheet[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          type: kind,
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        if (query.trim()) params.set('q', query.trim());
        const response = await fetch(`/api/membership?${params}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load registry records.');
        setRows(data.rows);
        setTotal(data.total);
        setQueryMs(data.queryMs);
      } catch (reason) {
        if (reason instanceof Error && reason.name !== 'AbortError') {
          setError(reason.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, page, query, refreshKey]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', memberId: '', mobileNo: '', employeeCode: '', baseStation: '', designation: '' });
    setShowForm(true);
  };

  const openEdit = (row: RegistryRow) => {
    setEditing(row);
    setForm({
      name: row.name,
      memberId: 'memberId' in row ? row.memberId : '',
      mobileNo: 'mobileNo' in row ? row.mobileNo : '',
      employeeCode: 'employeeCode' in row ? row.employeeCode : '',
      baseStation: 'baseStation' in row ? row.baseStation : '',
      designation: 'designation' in row ? row.designation : '',
    });
    setShowForm(true);
  };

  async function saveRecord() {
    const identity = kind === 'members' ? form.memberId.trim() : form.employeeCode.trim();
    if (!form.name.trim() || !identity) {
      setError(`Name and ${kind === 'members' ? 'Member ID' : 'E-Code'} are required.`);
      return;
    }

    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/membership?type=${kind}`, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _id: editing?._id, ...form }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save this record.');
      setShowForm(false);
      setPage(1);
      setRefreshKey(value => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(row: RegistryRow) {
    const identity = 'memberId' in row ? row.memberId : row.employeeCode;
    if (!confirm(`Delete ${row.name} (${identity}) from the registry?`)) return;
    setError('');
    try {
      const params = new URLSearchParams({ type: kind, id: row._id });
      const response = await fetch(`/api/membership?${params}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete this record.');
      setRefreshKey(value => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function readWorkbook(file?: File) {
    if (!file) return;
    setImportError('');
    setImportRows([]);
    try {
      if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
        throw new Error('Choose an Excel workbook (.xlsx or .xlsm).');
      }
      const sheets = await readXlsxFile(file);
      const parsed = sheets.map(({ sheet, data }) => ({ sheet, data: data as unknown[][] }));
      if (!parsed.length) throw new Error('No worksheets found in the selected file.');
      setWorkbook(parsed);
      const failures: string[] = [];
      for (const sheet of parsed) {
        try {
          const records = parseSheet(sheet, kind);
          setSelectedSheet(sheet.sheet);
          setImportRows(records);
          setImportError('');
          return;
        } catch (reason) {
          failures.push(reason instanceof Error ? reason.message : String(reason));
        }
      }
      setSelectedSheet(parsed[0].sheet);
      setImportRows([]);
      setImportError(failures[0] || 'No matching worksheet found.');
    } catch (reason) {
      setWorkbook([]);
      setSelectedSheet('');
      setImportError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function chooseSheet(sheetName: string) {
    setSelectedSheet(sheetName);
    setImportError('');
    const sheet = workbook.find(item => item.sheet === sheetName);
    if (!sheet) {
      setImportRows([]);
      setImportError('Selected worksheet was not found.');
      return;
    }
    try {
      setImportRows(parseSheet(sheet, kind));
    } catch (reason) {
      setImportRows([]);
      setImportError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function importWorkbook() {
    if (!importRows.length) return;
    setImporting(true);
    setImportError('');
    let imported = 0;
    let updated = 0;
    let unchanged = 0;
    try {
      for (let start = 0; start < importRows.length; start += IMPORT_BATCH_SIZE) {
        const records = importRows.slice(start, start + IMPORT_BATCH_SIZE);
        setImportProgress(`Uploading ${Math.min(start + records.length, importRows.length)} / ${importRows.length}`);
        const response = await fetch(`/api/membership/import?type=${kind}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ records }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Excel import failed.');
        imported += data.imported || 0;
        updated += data.updated || 0;
        unchanged += Math.max(0, (data.matched || 0) - (data.updated || 0));
      }
      alert(`Import complete: ${imported} inserted, ${updated} updated and ${unchanged} unchanged.`);
      setWorkbook([]);
      setSelectedSheet('');
      setImportRows([]);
      setPage(1);
      setRefreshKey(value => value + 1);
    } catch (reason) {
      setImportError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  }

  function changeKind(nextKind: RegistryKind) {
    setKind(nextKind);
    setPage(1);
    setQuery('');
    setRows([]);
    setTotal(0);
    setQueryMs(null);
    setWorkbook([]);
    setImportRows([]);
    setSelectedSheet('');
    setImportError('');
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const identityLabel = kind === 'members' ? 'Member ID' : 'E-Code';

  return (
    <div className="pb-12">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Member & Employee Registry</h1>
          <p className="mt-1 text-sm text-gray-500">
            Indexed lookup, paginated browsing and Excel import. Registry IDs stay separate from customer records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.xlsm"
            className="hidden"
            onChange={(event: ChangeEvent<HTMLInputElement>) => readWorkbook(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Upload className="h-4 w-4" /> Select Excel
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add {kind === 'members' ? 'Member' : 'Employee'}
          </button>
        </div>
      </div>

      <div className="mb-4 flex gap-2 border-b border-gray-200">
        {(['members', 'employees'] as const).map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => changeKind(tab)}
            className={`border-b-2 px-4 py-3 text-sm font-semibold ${
              kind === tab ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {tab === 'members' ? 'Members' : 'Employees'}
            {kind === tab ? ` (${total.toLocaleString()})` : ''}
          </button>
        ))}
      </div>

      <section className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">Excel columns</p>
        <p className="mt-1">
          Members: <b>Name, Member ID, Mobile No</b>. Employees: <b>Name, Base Station, E-Code, Designation</b>.
          Keep IDs as Excel <b>Text</b> so leading zeroes are preserved.
        </p>
        <p className="mt-1 text-xs text-blue-800">
          Uploads are sent in 300-row batches. Re-importing the same ID updates that registry row instead of creating duplicates.
        </p>
      </section>

      {workbook.length > 1 && (
        <label className="mb-4 flex max-w-md items-center gap-3 text-sm font-medium text-gray-700">
          Workbook worksheet
          <select
            value={selectedSheet}
            onChange={event => chooseSheet(event.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2"
          >
            {workbook.map(sheet => <option key={sheet.sheet} value={sheet.sheet}>{sheet.sheet}</option>)}
          </select>
        </label>
      )}

      {(error || importError) && (
        <div role="alert" className="mb-4 whitespace-pre-line rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error || importError}
        </div>
      )}

      {importRows.length > 0 && (
        <section className="mb-5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold text-gray-900">Excel import preview</h2>
              <p className="mt-1 text-sm text-gray-500">{importRows.length.toLocaleString()} rows ready to import</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={importWorkbook}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {importing ? importProgress || 'Importing…' : `Import ${importRows.length.toLocaleString()} rows`}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => { setWorkbook([]); setImportRows([]); setSelectedSheet(''); }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  {(kind === 'members'
                    ? ['Name', 'Member ID', 'Mobile No']
                    : ['Name', 'E-Code', 'Base Station', 'Designation']).map(label => (
                    <th key={label} className="px-3 py-2">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {importRows.slice(0, 5).map((row, index) => (
                  <tr key={index}>
                    <td className="px-3 py-2">{row.name}</td>
                    {kind === 'members' && 'memberId' in row ? (
                      <>
                        <td className="px-3 py-2 font-mono">{row.memberId}</td>
                        <td className="px-3 py-2">{row.mobileNo || '—'}</td>
                      </>
                    ) : kind === 'employees' && 'employeeCode' in row ? (
                      <>
                        <td className="px-3 py-2 font-mono">{row.employeeCode}</td>
                        <td className="px-3 py-2">{row.baseStation || '—'}</td>
                        <td className="px-3 py-2">{row.designation || '—'}</td>
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
            {importRows.length > 5 && <p className="mt-2 text-xs text-gray-500">Showing first 5 rows.</p>}
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={event => { setQuery(event.target.value); setPage(1); }}
            placeholder={`Search name, ${identityLabel.toLowerCase()}${kind === 'members' ? ' or mobile' : ''}…`}
            className="w-full rounded-lg border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
          />
        </label>
        <div className="flex items-center gap-3 text-sm text-gray-500">
          {queryMs !== null && <span>DB query: {queryMs} ms</span>}
          <span>{total.toLocaleString()} records</span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                {kind === 'members' ? (
                  <>
                    <th className="px-5 py-3">Member ID</th>
                    <th className="px-5 py-3">Mobile No</th>
                  </>
                ) : (
                  <>
                    <th className="px-5 py-3">E-Code</th>
                    <th className="px-5 py-3">Base Station</th>
                    <th className="px-5 py-3">Designation</th>
                  </>
                )}
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={kind === 'members' ? 4 : 5} className="px-5 py-12 text-center text-gray-500">Loading registry…</td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={kind === 'members' ? 4 : 5} className="px-5 py-12 text-center text-gray-500">
                    <Users className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                    No {kind} found. Add one or import an Excel workbook.
                  </td>
                </tr>
              ) : rows.map(row => (
                <tr key={row._id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900">{row.name}</td>
                  {'memberId' in row ? (
                    <>
                      <td className="px-5 py-3 font-mono text-gray-700">{row.memberId}</td>
                      <td className="px-5 py-3 text-gray-600">{row.mobileNo || '—'}</td>
                    </>
                  ) : (
                    <>
                      <td className="px-5 py-3 font-mono text-gray-700">{row.employeeCode}</td>
                      <td className="px-5 py-3 text-gray-600">{row.baseStation || '—'}</td>
                      <td className="px-5 py-3 text-gray-600">{row.designation || '—'}</td>
                    </>
                  )}
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => openEdit(row)} className="rounded-md p-2 text-blue-600 hover:bg-blue-50" aria-label="Edit record">
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => deleteRecord(row)} className="rounded-md p-2 text-red-600 hover:bg-red-50" aria-label="Delete record">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm">
          <span className="text-gray-500">
            Page {Math.min(page, pageCount)} of {pageCount}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)} className="rounded border border-gray-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={page >= pageCount || loading} onClick={() => setPage(current => current + 1)} className="rounded border border-gray-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h2 className="font-semibold text-gray-900">
                {editing ? `Edit ${kind === 'members' ? 'Member' : 'Employee'}` : `Add ${kind === 'members' ? 'Member' : 'Employee'}`}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close form">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="text-sm font-medium text-gray-700">
                Name *
                <input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5" />
              </label>
              <label className="text-sm font-medium text-gray-700">
                {identityLabel} *
                <input
                  value={kind === 'members' ? form.memberId : form.employeeCode}
                  onChange={event => setForm({
                    ...form,
                    ...(kind === 'members' ? { memberId: event.target.value } : { employeeCode: event.target.value }),
                  })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                />
              </label>
              {kind === 'members' ? (
                <label className="text-sm font-medium text-gray-700 sm:col-span-2">
                  Mobile No
                  <input value={form.mobileNo} onChange={event => setForm({ ...form, mobileNo: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5" />
                </label>
              ) : (
                <>
                  <label className="text-sm font-medium text-gray-700">
                    Base Station
                    <input value={form.baseStation} onChange={event => setForm({ ...form, baseStation: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5" />
                  </label>
                  <label className="text-sm font-medium text-gray-700">
                    Designation
                    <input value={form.designation} onChange={event => setForm({ ...form, designation: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5" />
                  </label>
                </>
              )}
            </div>
            <div className="flex gap-3 border-t border-gray-200 px-5 py-4">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700">Cancel</button>
              <button type="button" onClick={saveRecord} disabled={saving} className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
