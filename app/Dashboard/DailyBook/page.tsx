'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, RefreshCw, TrendingUp, Fuel, Receipt, Wallet, Plus, X, Download, Pencil, Trash2,
  Import,
} from 'lucide-react';
import { exportSettlements } from '@/lib/bookExports';
import {
  getSettlementSheetNames,
  importSettlements,
  inspectSettlementImport,
  type SettlementImportResult,
  type UnresolvedDriver,
} from '@/lib/importSettlements';

/**
 * The daily book — the register the office used to keep in Excel, one row per
 * driver per duty.
 *
 * Note the two different money columns: "Takings" is what the driver collected
 * that day, while "In hand" adds the float they were already carrying. The
 * spreadsheet only ever showed the second one, which is why its "Total" column
 * cannot be summed into a revenue figure.
 */

type Settlement = {
  _id: string;
  date: string;
  driverName: string;
  driverId: string;
  shift: 'day' | 'night' | null;
  dutyType: 'day' | 'night' | 'leave' | 'off' | 'service' | 'unknown';
  dutyNote: string;
  openingBalance: number;
  earnings: Record<string, number>;
  totalEarnings: number;
  cashInHand: number;
  fuelExpense: number;
  tollExpense: number;
  rapidoRecharge?: number;
  totalExpense: number;
  netTotal: number;
  transferToBank: number;
  cashGiven: number;
  closingBalance: number;
  computedClosingBalance: number;
  discrepancy: boolean;
  discrepancyKind: string[];
  conflicts?: { sheet: string; totalEarnings: number }[];
  notes: string[];
  origin: 'sheet' | 'app';
};

type Summary = {
  totalEarnings: number; fuelExpense: number; tollExpense: number;
  rapidoRecharge?: number;
  totalExpense: number; transferToBank: number; cashGiven: number;
  duties: number; netTotal: number;
};

type Driver = { _id: string; name: string };

const CHANNELS = [
  ['uber', 'Uber'],
  ['uberCash', 'Uber Cash'],
  ['rapidoCash', 'Rapido Cash'],
  ['rapidoAccount', 'Rapido A/c'],
  ['upiBank', 'UPI (Bank)'],
  ['personalUpi', 'Personal UPI'],
  ['offline', 'Offline'],
  ['advance', 'Advance'],
] as const;

const DUTY_STYLES: Record<Settlement['dutyType'], string> = {
  day: 'bg-blue-100 text-blue-700',
  night: 'bg-indigo-100 text-indigo-700',
  leave: 'bg-amber-100 text-amber-700',
  off: 'bg-gray-200 text-gray-600',
  service: 'bg-purple-100 text-purple-700',
  unknown: 'bg-gray-100 text-gray-500',
};

const rupees = (n: number) =>
  `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Current month as YYYY-MM, which is what the API expects. */
function currentMonth() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function DailyBookPage() {
  const [rows, setRows] = useState<Settlement[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [month, setMonth] = useState(currentMonth());
  const [driverId, setDriverId] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Settlement | null>(null);
  const [importing, setImporting] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [importSheets, setImportSheets] = useState<string[]>([]);
  const [selectedImportSheet, setSelectedImportSheet] = useState('');
  const [driverMatchModal, setDriverMatchModal] = useState<{
    file: File;
    sheetName: string;
    driversList: Driver[];
    unresolved: UnresolvedDriver[];
    matchedRows: number;
  } | null>(null);
  const [driverOverrides, setDriverOverrides] = useState<Record<string, string>>({});
  const [importReport, setImportReport] = useState<SettlementImportResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ month, limit: '500' });
      if (driverId) params.set('driverId', driverId);
      if (onlyFlagged) params.set('discrepancy', 'true');

      const res = await fetch(`/api/settlement?${params}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to load the daily book');

      setRows(json.rows);
      setSummary(json.summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [month, driverId, onlyFlagged]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    fetch('/api/driver', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setDrivers(Array.isArray(d) ? d : d.rows ?? []))
      .catch(() => setDrivers([]));
  }, []);

  // Group by date so the page reads like the register it replaces.
  const byDate = useMemo(() => {
    const map = new Map<string, Settlement[]>();
    for (const r of rows) {
      const key = r.date.slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);

  async function remove(row: Settlement) {
    if (!confirm(`Delete ${row.driverName}'s duty on ${row.date.slice(0, 10)}?`)) return;
    const res = await fetch(`/api/settlement/${row._id}`, { method: 'DELETE' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? 'Could not delete'); return; }
    if (j.note) alert(j.note);
    load();
  }

  async function fetchLatestDrivers(): Promise<Driver[]> {
    try {
      const res = await fetch('/api/driver', { cache: 'no-store' });
      const d = res.ok ? await res.json() : [];
      const list: Driver[] = Array.isArray(d) ? d : d.rows ?? [];
      setDrivers(list);
      return list;
    } catch {
      return drivers;
    }
  }

  async function saveImport(
    file: File,
    sheetName: string,
    overrides?: Record<string, string>,
    providedDrivers?: Driver[],
  ) {
    const latestDrivers = providedDrivers ?? (await fetchLatestDrivers());
    if (!overrides) {
      const inspection = await inspectSettlementImport(file, latestDrivers, sheetName);
      if (inspection.unresolved.length > 0) {
        const initial: Record<string, string> = {};
        for (const u of inspection.unresolved) {
          initial[u.sheetName] = u.candidates[0]?._id ?? '';
        }
        setDriverOverrides(initial);
        setDriverMatchModal({
          file,
          sheetName,
          driversList: latestDrivers,
          unresolved: inspection.unresolved,
          matchedRows: inspection.matchedRows,
        });
        return;
      }
    }

    const result = await importSettlements(file, latestDrivers, sheetName, overrides);
    const latestMonth = result.months[result.months.length - 1];
    if (!latestMonth || latestMonth === month) await load();
    else setMonth(latestMonth);
    setImportReport(result);
  }

  async function confirmDriverMatches() {
    if (!driverMatchModal) return;
    setImporting(true);
    setError(null);
    try {
      const { file, sheetName, driversList } = driverMatchModal;
      setDriverMatchModal(null);
      await saveImport(file, sheetName, driverOverrides, driversList);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setImporting(false);
    }
  }

  async function handleImport(file?: File) {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const sheets = await getSettlementSheetNames(file);
      if (!sheets.length) throw new Error('No worksheets were found in this workbook.');
      if (sheets.length > 1) {
        setPendingImportFile(file);
        setImportSheets(sheets);
        setSelectedImportSheet(sheets[0]);
      } else {
        await saveImport(file, sheets[0]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setImporting(false);
      if (importInput.current) importInput.current.value = '';
    }
  }

  async function confirmImportSheet() {
    if (!pendingImportFile || !selectedImportSheet) return;
    setImporting(true);
    setError(null);
    try {
      await saveImport(pendingImportFile, selectedImportSheet);
      setPendingImportFile(null);
      setImportSheets([]);
      setSelectedImportSheet('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setImporting(false);
    }
  }

  const flaggedCount = rows.filter((r) => r.discrepancy).length;

  // Names the file after the filters in force, so two exports never collide.
  const exportLabel = [
    month,
    driverId ? (drivers.find((d) => d._id === driverId)?.name ?? 'driver') : null,
    onlyFlagged ? 'needs-review' : null,
  ].filter(Boolean).join('_');

  return (
    <div className="pb-16">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Daily Book</h1>
          <p className="text-sm text-gray-500 mt-1">
            Driver takings and expenses, one row per duty.
          </p>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          <input
            ref={importInput}
            type="file"
            accept=".xlsx,.xlsm"
            className="hidden"
            onChange={(e) => handleImport(e.target.files?.[0])}
          />
          <button
            onClick={() => importInput.current?.click()}
            disabled={importing || !drivers.length}
            title="Import duties from an Excel workbook"
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            <Import className="w-4 h-4" /> {importing ? 'Importing…' : 'Import'}
          </button>
          <button
            onClick={() => exportSettlements(rows, exportLabel)}
            disabled={!rows.length}
            title="Exports exactly the rows below, with the filters currently applied"
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium"
            style={{ background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }}
          >
            <Plus className="w-4 h-4" /> Add duty
          </button>
          <button
            onClick={load}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        />
        <select
          value={driverId}
          onChange={(e) => setDriverId(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm min-w-45"
        >
          <option value="">All drivers</option>
          {drivers.map((d) => (
            <option key={d._id} value={d._id}>{d.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />
          Only rows needing review
        </label>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
          <StatCard label="Takings" value={rupees(summary.totalEarnings)} icon={TrendingUp} tone="emerald"
            hint={`${summary.duties} duties`} />
          <StatCard label="Fuel" value={rupees(summary.fuelExpense)} icon={Fuel} tone="orange" />
          <StatCard label="Toll" value={rupees(summary.tollExpense)} icon={Receipt} tone="orange" />
          <StatCard label="Rapido recharge" value={rupees(summary.rapidoRecharge ?? 0)} icon={Receipt} tone="orange" />
          <StatCard label="Net" value={rupees(summary.netTotal)} icon={Wallet} tone="blue"
            hint="takings − expenses" />
          <StatCard
            label="Needs review"
            value={String(flaggedCount)}
            icon={AlertTriangle}
            tone={flaggedCount ? 'amber' : 'gray'}
            hint="book vs arithmetic"
          />
        </div>
      )}

      {loading && rows.length === 0 && (
        <div className="text-center py-16 text-gray-500">Loading the book…</div>
      )}

      {!loading && rows.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          No duties recorded for this month.
        </div>
      )}

      {/* The book */}
      <div className="space-y-6">
        {byDate.map(([date, dayRows]) => {
          const dayTakings = dayRows.reduce((a, r) => a + r.totalEarnings, 0);
          const dayExpense = dayRows.reduce((a, r) => a + r.totalExpense, 0);

          return (
            <div key={date} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-b border-gray-200">
                <div className="font-medium text-gray-900">
                  {new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
                    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
                  })}
                </div>
                <div className="text-sm text-gray-600">
                  Takings <strong className="text-gray-900">{rupees(dayTakings)}</strong>
                  <span className="mx-2 text-gray-300">|</span>
                  Expenses <strong className="text-gray-900">{rupees(dayExpense)}</strong>
                  <span className="mx-2 text-gray-300">|</span>
                  Net <strong className="text-gray-900">{rupees(dayTakings - dayExpense)}</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-100">
                      <th className="px-5 py-2 font-medium">Driver</th>
                      <th className="px-3 py-2 font-medium">Duty</th>
                      <th className="px-3 py-2 font-medium text-right">Opening</th>
                      <th className="px-3 py-2 font-medium text-right">Takings</th>
                      <th className="px-3 py-2 font-medium text-right">In hand</th>
                      <th className="px-3 py-2 font-medium text-right">Fuel</th>
                      <th className="px-3 py-2 font-medium text-right">Toll</th>
                      <th className="px-3 py-2 font-medium text-right">Rapido rech.</th>
                      <th className="px-3 py-2 font-medium text-right">Net</th>
                      <th className="px-3 py-2 font-medium text-right">To bank</th>
                      <th className="px-3 py-2 font-medium text-right">Cash in</th>
                      <th className="px-3 py-2 font-medium text-right">Carried</th>
                      <th className="px-5 py-2 font-medium text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayRows.map((r) => (
                      <tr key={r._id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-gray-900">{r.driverName}</span>
                            {r.discrepancy && (
                              <span
                                title={`The book and the arithmetic disagree on: ${r.discrepancyKind.join(', ')}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-amber-100 text-amber-700"
                              >
                                <AlertTriangle className="w-3 h-3" /> check
                              </span>
                            )}
                          </div>
                          {r.notes.length > 0 && (
                            <div className="text-[11px] text-gray-400 mt-0.5">{r.notes.join(' · ')}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-xs ${DUTY_STYLES[r.dutyType]}`}>
                            {r.dutyType}
                          </span>
                          {r.dutyNote && (
                            <div className="text-[11px] text-gray-400 mt-0.5 max-w-40 truncate" title={r.dutyNote}>
                              {r.dutyNote}
                            </div>
                          )}
                        </td>
                        <Money v={r.openingBalance} />
                        <Money v={r.totalEarnings} bold />
                        <Money v={r.cashInHand} muted />
                        <Money v={r.fuelExpense} />
                        <Money v={r.tollExpense} />
                        <Money v={r.rapidoRecharge ?? 0} />
                        <Money v={r.netTotal} bold />
                        <Money v={r.transferToBank} />
                        <Money v={r.cashGiven} />
                        <td className="px-3 py-2.5 text-right">
                          <span className={r.closingBalance < 0 ? 'text-red-600 font-medium' : 'text-gray-900'}>
                            {rupees(r.closingBalance)}
                          </span>
                          {Math.abs(r.closingBalance - r.computedClosingBalance) > 1 && (
                            <div
                              className="text-[11px] text-amber-600"
                              title="What the book carried forward differs from what the arithmetic gives."
                            >
                              calc {rupees(r.computedClosingBalance)}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap">
                          <button onClick={() => { setEditing(r); setShowForm(true); }}
                            className="p-1.5 rounded hover:bg-gray-100 text-gray-500" title="Edit">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => remove(r)}
                            className="p-1.5 rounded hover:bg-red-50 text-red-500 ml-1" title="Delete">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {showForm && (
        <AddDutyForm
          entry={editing}
          drivers={drivers}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); load(); }}
        />
      )}

      {pendingImportFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Choose worksheet</h2>
            <p className="mt-1 text-sm text-gray-500">
              This workbook has multiple tabs. Import only the tab containing the daily register.
            </p>
            <p className="mt-3 truncate text-xs text-gray-400" title={pendingImportFile.name}>
              {pendingImportFile.name}
            </p>
            <select
              value={selectedImportSheet}
              onChange={(e) => setSelectedImportSheet(e.target.value)}
              className="mt-4 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {importSheets.map((sheet) => <option key={sheet} value={sheet}>{sheet}</option>)}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setPendingImportFile(null);
                  setImportSheets([]);
                  setSelectedImportSheet('');
                }}
                disabled={importing}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={confirmImportSheet}
                disabled={importing || !selectedImportSheet}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Import worksheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {driverMatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Match drivers before importing</h2>
            <p className="mt-1 text-sm text-gray-500">
              {driverMatchModal.matchedRows} row(s) matched automatically. Select the correct driver for the name(s) below:
            </p>
            <div className="mt-4 space-y-3">
              {driverMatchModal.unresolved.map((u) => (
                <div key={u.sheetName} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <span className="font-medium text-gray-900">{u.sheetName}</span>
                      <span className="ml-2 text-xs text-gray-400">({u.count} row{u.count > 1 ? 's' : ''})</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      u.reason === 'ambiguous'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {u.reason === 'ambiguous' ? 'Multiple drivers matched' : 'No matching driver'}
                    </span>
                  </div>
                  <select
                    value={driverOverrides[u.sheetName] ?? ''}
                    onChange={(e) => setDriverOverrides({ ...driverOverrides, [u.sheetName]: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="">Skip this driver</option>
                    {u.candidates.length > 0 && (
                      <optgroup label="Matching drivers">
                        {u.candidates.map((c) => (
                          <option key={c._id} value={c._id}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="All drivers">
                      {driverMatchModal.driversList.map((d) => (
                        <option key={d._id} value={d._id}>{d.name}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDriverMatchModal(null)}
                disabled={importing}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={confirmDriverMatches}
                disabled={importing}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Continue import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {importReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Import Summary</h2>
              <button onClick={() => setImportReport(null)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              Imported <strong>{importReport.imported}</strong> of <strong>{importReport.total}</strong> matched duties.
              {importReport.skipped > 0 && ` Skipped ${importReport.skipped} row(s).`}
            </p>

            {importReport.importedItems.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mb-1.5">
                  Imported ({importReport.importedItems.length})
                </div>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-emerald-200 bg-emerald-50/50 divide-y divide-emerald-100 text-xs">
                  {importReport.importedItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between px-3 py-1.5 text-emerald-900">
                      <span className="font-medium">
                        {item.driverName}
                        {item.sheetName && item.sheetName.toLowerCase() !== item.driverName.toLowerCase()
                          ? ` (sheet: ${item.sheetName})`
                          : ''}
                      </span>
                      <span className="text-emerald-700">{item.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {importReport.skippedItems.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 mb-1.5">
                  Not Imported / Skipped ({importReport.skippedItems.length})
                </div>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50/50 divide-y divide-amber-100 text-xs">
                  {importReport.skippedItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between px-3 py-1.5 text-amber-900">
                      <span>
                        <strong>{item.sheetName}</strong> — {item.reason === 'ambiguous' ? 'Multiple drivers matched' : 'No matching driver'}
                      </span>
                      <span className="text-amber-700">{item.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {importReport.failures.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-red-700 mb-1.5">
                  Failed ({importReport.failures.length})
                </div>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800 space-y-1">
                  {importReport.failures.map((f, idx) => <div key={idx}>{f}</div>)}
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setImportReport(null)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Money({ v, bold, muted }: { v: number; bold?: boolean; muted?: boolean }) {
  return (
    <td className={`px-3 py-2.5 text-right ${bold ? 'font-medium text-gray-900' : muted ? 'text-gray-400' : 'text-gray-700'}`}>
      {v ? rupees(v) : <span className="text-gray-300">—</span>}
    </td>
  );
}

function StatCard({
  label, value, icon: Icon, tone, hint,
}: {
  label: string; value: string; icon: React.ElementType;
  tone: 'emerald' | 'orange' | 'blue' | 'amber' | 'gray'; hint?: string;
}) {
  const tones = {
    emerald: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-orange-50 text-orange-600',
    blue: 'bg-blue-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    gray: 'bg-gray-100 text-gray-400',
  };
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-gray-500">{label}</span>
        <span className={`p-1.5 rounded-lg ${tones[tone]}`}><Icon className="w-4 h-4" /></span>
      </div>
      <div className="text-xl font-semibold text-gray-900">{value}</div>
      {hint && <div className="text-[11px] text-gray-400 mt-0.5">{hint}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function AddDutyForm({
  entry, drivers, onClose, onSaved,
}: {
  entry: Settlement | null; drivers: Driver[]; onClose: () => void; onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    date: entry ? entry.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    driverId: entry?.driverId ?? '',
    dutyType: (entry?.dutyType ?? 'day') as string,
    dutyNote: entry?.dutyNote ?? '',
    openingBalance: entry ? String(entry.openingBalance ?? 0) : '',
    rapidoRecharge: entry?.rapidoRecharge ? String(entry.rapidoRecharge) : '',
    transferToBank: entry?.transferToBank ? String(entry.transferToBank) : '',
    cashGiven: entry?.cashGiven ? String(entry.cashGiven) : '',
  });
  const [earnings, setEarnings] = useState<Record<string, string>>(
    Object.fromEntries(CHANNELS.map(([k]) => [k, entry?.earnings?.[k] ? String(entry.earnings[k]) : ''])),
  );

  /*
   * Itemised expenses. A duty routinely has two or three CNG fills and a toll
   * both ways; one box per category forced staff to add them up on a phone
   * calculator first. Each line is amount + optional note, and the totals sum
   * live.
   */
  type Line = { amount: string; quantity?: string; note: string };
  const fromStored = (rows?: { amount: number; quantity?: number | null; note?: string }[], lump?: number): Line[] => {
    if (rows?.length) {
      return rows.map((r) => ({
        amount: String(r.amount),
        quantity: r.quantity ? String(r.quantity) : '',
        note: r.note ?? '',
      }));
    }
    if (lump) return [{ amount: String(lump), quantity: '', note: '' }];
    return [];
  };
  const [fuelLines, setFuelLines] = useState<Line[]>(
    fromStored((entry as never as { fuelEntries?: { amount: number; quantity?: number | null; note?: string }[] })?.fuelEntries, entry?.fuelExpense),
  );
  const [tollLines, setTollLines] = useState<Line[]>(
    fromStored((entry as never as { tollEntries?: { amount: number; note?: string }[] })?.tollEntries, entry?.tollExpense),
  );

  /*
   * Auto-population. Picking a driver pulls their assigned vehicle, their usual
   * shift, and the float they are currently holding — so the person entering
   * the book types money, not context the system already knows.
   */
  const [prefill, setPrefill] = useState<{
    vehicle: string | null;
    openingBalance: number;
    defaultShift: string | null;
  } | null>(null);

  useEffect(() => {
    if (!form.driverId || entry) { setPrefill(null); return; }
    let cancelled = false;
    const prevDate = (() => {
      if (!form.date) return '';
      const d = new Date(`${form.date}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime())) return '';
      d.setUTCDate(d.getUTCDate() - 1);
      return d.toISOString().slice(0, 10);
    })();

    Promise.all([
      fetch(`/api/driver/${form.driverId}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      prevDate
        ? fetch(`/api/settlement?driverId=${form.driverId}&to=${prevDate}&limit=1`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),
    ])
      .then(([d, prevSettlement]) => {
        if (cancelled || !d) return;
        const prevRow = prevSettlement?.rows?.[0];
        // Yesterday's Rest Amount (closingBalance) becomes today's Opening Balance.
        const carriedOpening =
          prevRow && prevRow.closingBalance !== undefined && prevRow.closingBalance !== null
            ? Number(prevRow.closingBalance) || 0
            : Number(d.currentBalance) || 0;
        setPrefill({
          vehicle: d.vehicle ?? null,
          openingBalance: carriedOpening,
          defaultShift: d.defaultShift ?? null,
        });
        setForm((f) => ({
          ...f,
          ...(d.defaultShift ? { dutyType: d.defaultShift } : {}),
          openingBalance: String(carriedOpening),
        }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.driverId, form.date]);

  /*
   * A driver on leave earns and spends nothing — asking for eight collection
   * channels and expense lines on their day off was just noise. Off-duty types
   * collapse the form to date, driver and a note, and save zeros.
   */
  const offDuty = form.dutyType === 'leave' || form.dutyType === 'off';

  const sumLines = (rows: Line[]) => rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const opening = form.openingBalance !== '' ? (Number(form.openingBalance) || 0) : (prefill?.openingBalance ?? 0);
  const takings = offDuty ? 0 : CHANNELS.reduce((a, [k]) => a + (Number(earnings[k]) || 0), 0);
  const rapidoRechargeAmt = offDuty ? 0 : (Number(form.rapidoRecharge) || 0);
  const expense = offDuty ? 0 : sumLines(fuelLines) + sumLines(tollLines) + rapidoRechargeAmt;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.driverId) { setError('Pick a driver'); return; }
    setSaving(true); setError(null);
    try {
      const toEntries = (rows: Line[]) =>
        rows
          .map((r) => {
            const qty = Number(r.quantity);
            return {
              amount: Number(r.amount) || 0,
              ...(Number.isFinite(qty) && qty > 0 ? { quantity: Math.round(qty * 1000) / 1000 } : {}),
              note: r.note.trim(),
            };
          })
          .filter((r) => r.amount > 0);

      const openingBalancePayload =
        form.openingBalance !== '' ? { openingBalance: Number(form.openingBalance) || 0 } : {};

      const payload = offDuty
        ? {
            date: form.date,
            driverId: form.driverId,
            dutyType: form.dutyType,
            dutyNote: form.dutyNote,
            ...openingBalancePayload,
            earnings: Object.fromEntries(CHANNELS.map(([k]) => [k, 0])),
            fuelEntries: [], tollEntries: [],
            fuelExpense: 0, tollExpense: 0, rapidoRecharge: 0,
            transferToBank: 0, cashGiven: 0,
          }
        : {
            date: form.date,
            driverId: form.driverId,
            dutyType: form.dutyType,
            dutyNote: form.dutyNote,
            ...openingBalancePayload,
            rapidoRecharge: Number(form.rapidoRecharge) || 0,
            transferToBank: Number(form.transferToBank) || 0,
            cashGiven: Number(form.cashGiven) || 0,
            earnings: Object.fromEntries(CHANNELS.map(([k]) => [k, Number(earnings[k]) || 0])),
            fuelEntries: toEntries(fuelLines),
            tollEntries: toEntries(tollLines),
            ...(fuelLines.length === 0 ? { fuelExpense: 0 } : {}),
            ...(tollLines.length === 0 ? { tollExpense: 0 } : {}),
          };

      const res = await fetch(entry ? `/api/settlement/${entry._id}` : '/api/settlement', {
        method: entry ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not save');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  const lineEditor = (
    label: string,
    lines: Line[],
    setLines: (l: Line[]) => void,
    notePlaceholder: string,
    withQuantity = false,
  ) => {
    const totalQty = withQuantity
      ? lines.reduce((a, r) => a + (Number(r.quantity) || 0), 0)
      : 0;
    const totalAmt = sumLines(lines);
    const avgRate = withQuantity && totalQty > 0 ? totalAmt / totalQty : 0;

    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">{label}</span>
          <span className="text-xs text-gray-500">
            {rupees(totalAmt)}
            {withQuantity && totalQty > 0 && (
              <span className="ml-1.5 text-blue-600 font-medium">
                · {Math.round(totalQty * 100) / 100} L/kg (₹{avgRate.toFixed(2)}/unit)
              </span>
            )}
          </span>
        </div>
        <div className="space-y-2">
          {lines.map((line, i) => {
            const amt = Number(line.amount) || 0;
            const qty = Number(line.quantity) || 0;
            const rate = withQuantity && amt > 0 && qty > 0 ? amt / qty : 0;
            return (
              <div key={i} className="space-y-1">
                <div className="flex min-w-0 gap-2">
                  <input type="number" min="0" step="0.01" placeholder="₹" value={line.amount}
                    onChange={(e) => setLines(lines.map((l, j) => (j === i ? { ...l, amount: e.target.value } : l)))}
                    className="w-24 shrink-0 px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                  {withQuantity && (
                    <input type="number" min="0" step="0.01" placeholder="Kg/L" value={line.quantity ?? ''}
                      title="Optional fuel quantity in Kg or Litre"
                      onChange={(e) => setLines(lines.map((l, j) => (j === i ? { ...l, quantity: e.target.value } : l)))}
                      className="w-20 shrink-0 px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                  )}
                  <input placeholder={notePlaceholder} value={line.note}
                    onChange={(e) => setLines(lines.map((l, j) => (j === i ? { ...l, note: e.target.value } : l)))}
                    className="w-full min-w-0 flex-1 px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                  <button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))}
                    className="shrink-0 p-1.5 rounded hover:bg-red-50 text-red-500" title="Remove line">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {rate > 0 && (
                  <div className="text-[11px] text-blue-600 pl-1">
                    Rate: ₹{rate.toFixed(2)} per L/kg
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => setLines([...lines, { amount: '', ...(withQuantity ? { quantity: '' } : {}), note: '' }])}
            className="w-full px-3 py-1.5 rounded-lg border border-dashed border-gray-300 text-xs text-gray-600 hover:bg-gray-50">
            + Add {label.toLowerCase()} line
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-xl w-full min-w-0 max-w-2xl max-h-[calc(100dvh-1rem)] overflow-x-hidden overflow-y-auto">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-gray-200 sticky top-0 bg-white">
          <h2 className="font-semibold text-gray-900">{entry ? 'Edit duty' : 'Add a duty'}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <form onSubmit={submit} className="p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Date">
              <input type="date" required value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </Field>
            <Field label="Driver">
              <select required value={form.driverId} disabled={Boolean(entry)}
                onChange={(e) => setForm({ ...form, driverId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                <option value="">Select…</option>
                {drivers.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </Field>
            <Field label="Duty type">
              <select value={form.dutyType}
                onChange={(e) => setForm({ ...form, dutyType: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                {['day', 'night', 'leave', 'off', 'service'].map((t) =>
                  <option key={t} value={t}>{t === 'leave' ? 'leave / absent' : t}</option>)}
              </select>
            </Field>
            <Field label="Note (optional)">
              <input value={form.dutyNote} placeholder={offDuty ? 'e.g. medical leave' : 'e.g. 9AM to 10PM'}
                onChange={(e) => setForm({ ...form, dutyNote: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </Field>
            <Field label="Opening balance (₹)">
              <input type="number" step="0.01" placeholder="0"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </Field>
          </div>

          {prefill && !offDuty && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 flex flex-wrap gap-x-6 gap-y-1">
              <span>Vehicle: <strong>{prefill.vehicle ?? 'none assigned'}</strong></span>
              <span>Carrying forward: <strong>{rupees(prefill.openingBalance)}</strong></span>
              {prefill.defaultShift && <span>Usual shift: <strong>{prefill.defaultShift}</strong></span>}
            </div>
          )}

          {offDuty ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
              Marked as {form.dutyType === 'leave' ? 'leave / absent' : 'off duty'} — no
              collections or expenses will be asked for. Their float carries
              forward unchanged.
            </div>
          ) : (
            <>
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Collected</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {CHANNELS.map(([key, label]) => (
                    <Field key={key} label={label} small>
                      <input type="number" min="0" step="0.01" placeholder="0"
                        value={earnings[key] ?? ''}
                        onChange={(e) => setEarnings({ ...earnings, [key]: e.target.value })}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                    </Field>
                  ))}
                </div>
              </div>

              <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 gap-5">
                {lineEditor('Fuel / CNG', fuelLines, setFuelLines, 'e.g. morning fill, IOCL pump', true)}
                {lineEditor('Toll & other', tollLines, setTollLines, 'e.g. Didarganj toll, parking')}
              </div>

              <div>
                <Field label="Rapido recharge (₹)" small>
                  <input type="number" min="0" step="0.01" placeholder="0" value={form.rapidoRecharge}
                    onChange={(e) => setForm({ ...form, rapidoRecharge: e.target.value })}
                    className="w-full sm:w-52 px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                </Field>
              </div>

              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Handed over</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="To bank" small>
                    <input type="number" min="0" step="0.01" placeholder="0" value={form.transferToBank}
                      onChange={(e) => setForm({ ...form, transferToBank: e.target.value })}
                      className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                  </Field>
                  <Field label="Cash to office" small>
                    <input type="number" min="0" step="0.01" placeholder="0" value={form.cashGiven}
                      onChange={(e) => setForm({ ...form, cashGiven: e.target.value })}
                      className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
                  </Field>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-600 space-y-1">
                <div className="flex justify-between">
                  <span>Opening</span><strong className="text-gray-900">{rupees(opening)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Takings</span><strong className="text-gray-900">{rupees(takings)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Expenses</span><strong className="text-gray-900">{rupees(expense)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Will carry forward</span>
                  <strong className="text-gray-900">
                    {rupees(opening + takings - expense
                      - (Number(form.transferToBank) || 0) - (Number(form.cashGiven) || 0))}
                  </strong>
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 rounded-lg text-white text-sm font-medium disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }}>
              {saving ? 'Saving…' : entry ? 'Save changes' : offDuty ? 'Mark day' : 'Save duty'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  label, children, small,
}: { label: string; children: React.ReactNode; small?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className={`block mb-1 text-gray-600 ${small ? 'text-[11px]' : 'text-xs'}`}>{label}</span>
      {children}
    </label>
  );
}
