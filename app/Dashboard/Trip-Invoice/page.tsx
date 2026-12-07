'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Printer, RotateCcw, Plus, Trash2, Save, Check } from 'lucide-react';
import {
  CustomTripInvoice,
  type CustomTripInvoiceData,
  type CustomTripInvoiceRow,
} from '@/components/ux/CustomTripInvoice';

const createExactInvoiceData = (): CustomTripInvoiceData => ({
  title: 'TRIP INVOICE',
  companyName: 'CSC TRAVELS SERVICES PRIVATE LIMITED',
  addressLine1: 'Floor No.: G, Building No./Flat No.: A, A P Villa, Road Number 8',
  addressLine2: 'Nearby Landmark: Near SBI ATM, District: Patna, State: Bihar — 800026',
  gstin: '10AAHCC0614L1Z5',
  invoiceNo: 'No.-0195',
  date: '05.12.2026',
  statusBadge: '',
  paymentStatusBadge: '',
  customerName: 'Vision EIS Consulting Pvt Ltd.',
  customerAddress: 'Office No. 1, 5th Floor, Stellar 1425, Plot No. 5, Sector-142, Noida- 201305, Uttar Pradesh',
  customerGstin: '09AACCV3030E1ZP',
  mobile: '90452 68001',
  tripType: 'Local Ride',
  vehicle: 'Dzire - (BR01PS6362)',
  paymentMode: '',
  pickup: 'Niyojan Bhawan',
  drop: 'Boring Road',
  routeBadge: '4 Days',
  startDate: '01/12/2026',
  endDate: '04/12/2026',
  startTime: '',
  endTime: '',
  kmStart: '',
  kmEnd: '',
  totalDistance: '',
  totalDuration: '4 Days',
  rows: [
    {
      slNo: 1,
      particulars: 'Distance Travel/Hourly Charge (for 8 hour)',
      sac: '996421',
      qtyUnit: '1 day',
      rate: '₹2,000.00',
      amount: '₹2,000.00',
    },
    {
      slNo: 2,
      particulars: 'Hourly Charge',
      sac: '996421',
      qtyUnit: '2 hr',
      rate: '₹250.00/hr',
      amount: '₹500.00',
    },
    {
      slNo: 3,
      particulars: 'Fuel Charge for one way',
      sac: '996421',
      qtyUnit: '—',
      rate: '—',
      amount: '₹0.00',
    },
  ],
  subtotalLabel: 'Total',
  subtotalAmount: '₹2,500.00',
  gstLabel: 'GST @ 5%',
  gstAmount: '₹125.00',
  grandTotalLabel: 'Grand Total (1 Day)',
  grandTotalAmount: '₹2,625.00',
  netPayableLabel: 'NET PAYABLE (4 DAYS: 01.12.26 TO 04.12.26)',
  netPayableAmount: '₹10,500.00',
  summaryPill1: 'Per Day Grand Total: ₹2,625.00',
  summaryPill2: '4 Days (01.12.26 to 04.12.26)',
  notes: [
    'Extra charges hourly will apply.',
    'Toll and Parking charges will apply',
  ],
  jurisdiction: 'Patna',
  accountName: 'CSC Travel Services Private Limited',
  bankName: 'ICICI Bank',
  accountNumber: '413505000807',
  ifscCode: 'ICIC0004135',
  showStamp: true,
  showQr: true,
});

type SavedTripInvoice = CustomTripInvoiceData & { _id: string; updatedAt?: string };

export default function TripInvoiceGeneratorPage() {
  const [data, setData] = useState<CustomTripInvoiceData>(createExactInvoiceData);
  const [saveToDb, setSaveToDb] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedTripInvoice[]>([]);

  const loadSavedInvoices = useCallback(async () => {
    try {
      const res = await fetch('/api/trip-invoice', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setSavedList(Array.isArray(json.rows) ? json.rows : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSavedInvoices();
  }, [loadSavedInvoices]);

  const saveInvoiceToDb = async (): Promise<boolean> => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch('/api/trip-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not save invoice');
      setSaveMessage(`Saved (${data.invoiceNo})`);
      await loadSavedInvoices();
      return true;
    } catch (e) {
      setSaveMessage(e instanceof Error ? e.message : 'Save failed');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePrintAndMaybeSave = async () => {
    if (saveToDb) {
      await saveInvoiceToDb();
    }
    window.print();
  };

  const deleteSavedInvoice = async (id: string) => {
    try {
      const res = await fetch(`/api/trip-invoice/${id}`, { method: 'DELETE' });
      if (res.ok) loadSavedInvoices();
    } catch {
      // ignore
    }
  };

  const updateField = <K extends keyof CustomTripInvoiceData>(
    key: K,
    value: CustomTripInvoiceData[K],
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const updateRow = (index: number, patch: Partial<CustomTripInvoiceRow>) => {
    setData((prev) => ({
      ...prev,
      rows: prev.rows.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  };

  const addRow = () => {
    setData((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          slNo: prev.rows.length + 1,
          particulars: '',
          sac: '996421',
          qtyUnit: '',
          rate: '',
          amount: '₹0.00',
        },
      ],
    }));
  };

  const removeRow = (index: number) => {
    setData((prev) => ({
      ...prev,
      rows: prev.rows
        .filter((_, i) => i !== index)
        .map((r, idx) => ({ ...r, slNo: idx + 1 })),
    }));
  };

  return (
    <div className="trip-invoice-page min-h-screen bg-slate-50 p-4 md:p-6">
      <style jsx global>{`
        @page { size: A4 portrait; margin: 6mm; }
        @media print {
          .no-print, aside, header, nav { display: none !important; }
          html, body { background: #ffffff !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
          main, .trip-invoice-page {
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
          }
          .custom-trip-invoice {
            box-shadow: none !important;
            max-width: 100% !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .custom-trip-invoice-body {
            padding: 10px 16px 12px !important;
          }
        }
      `}</style>

      {/* Top Bar */}
      <div className="no-print mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Trip Invoice Generator</h1>
          <p className="text-sm text-slate-500">
            Exact CSC Travels invoice layout with Sign, Mohar (Stamp), and Payment QR
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={saveToDb}
              onChange={(e) => setSaveToDb(e.target.checked)}
            />
            Save to DB
          </label>
          {saveToDb && (
            <button
              type="button"
              onClick={saveInvoiceToDb}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              {saveMessage?.startsWith('Saved') ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save Invoice'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setData(createExactInvoiceData())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            Reset to No.-0195
          </button>
          <button
            type="button"
            onClick={handlePrintAndMaybeSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }}
          >
            <Printer className="h-4 w-4" />
            {saveToDb ? 'Save & Print / PDF' : 'Print / Save PDF'}
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className="no-print mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-800">
          {saveMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-12">
        {/* Left: Editor */}
        <div className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-4 2xl:col-span-4">
          <h2 className="text-sm font-bold text-slate-900">Invoice &amp; Trip Details</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="mb-1 block text-slate-600">Invoice No.</span>
              <input
                value={data.invoiceNo}
                onChange={(e) => updateField('invoiceNo', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Invoice Date</span>
              <input
                value={data.date}
                onChange={(e) => updateField('date', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-slate-600">Billed To (Name)</span>
              <input
                value={data.customerName}
                onChange={(e) => updateField('customerName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-slate-600">Billed To Address</span>
              <input
                value={data.customerAddress}
                onChange={(e) => updateField('customerAddress', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Client GSTIN</span>
              <input
                value={data.customerGstin}
                onChange={(e) => updateField('customerGstin', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Phone</span>
              <input
                value={data.mobile}
                onChange={(e) => updateField('mobile', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Trip Type</span>
              <input
                value={data.tripType}
                onChange={(e) => updateField('tripType', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Pickup Location</span>
              <input
                value={data.pickup}
                onChange={(e) => updateField('pickup', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Drop Location</span>
              <input
                value={data.drop}
                onChange={(e) => updateField('drop', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="col-span-2 block">
              <span className="mb-1 block text-slate-600">Vehicle</span>
              <input
                value={data.vehicle}
                onChange={(e) => updateField('vehicle', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Start Date</span>
              <input
                value={data.startDate}
                onChange={(e) => updateField('startDate', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">End Date</span>
              <input
                value={data.endDate}
                onChange={(e) => updateField('endDate', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Particulars</h3>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add row
              </button>
            </div>
            <div className="space-y-2">
              {data.rows.map((row, i) => (
                <div key={i} className="grid grid-cols-12 items-center gap-1.5">
                  <input
                    value={row.particulars}
                    placeholder="Particulars"
                    onChange={(e) => updateRow(i, { particulars: e.target.value })}
                    className="col-span-5 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <input
                    value={row.qtyUnit}
                    placeholder="Qty/Unit"
                    onChange={(e) => updateRow(i, { qtyUnit: e.target.value })}
                    className="col-span-2 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <input
                    value={row.rate}
                    placeholder="Rate"
                    onChange={(e) => updateRow(i, { rate: e.target.value })}
                    className="col-span-2 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <input
                    value={row.amount}
                    placeholder="Amount"
                    onChange={(e) => updateRow(i, { amount: e.target.value })}
                    className="col-span-2 rounded border border-slate-300 px-1.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(i)}
                    className="col-span-1 flex justify-center text-red-500 hover:text-red-700"
                    title="Remove row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs">
            <label className="block">
              <span className="mb-1 block text-slate-600">Subtotal</span>
              <input
                value={data.subtotalAmount}
                onChange={(e) => updateField('subtotalAmount', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">GST @ 5%</span>
              <input
                value={data.gstAmount}
                onChange={(e) => updateField('gstAmount', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Grand Total</span>
              <input
                value={data.grandTotalAmount}
                onChange={(e) => updateField('grandTotalAmount', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-slate-600">Net Payable</span>
              <input
                value={data.netPayableAmount}
                onChange={(e) => updateField('netPayableAmount', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
              />
            </label>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={data.showStamp}
                  onChange={(e) => updateField('showStamp', e.target.checked)}
                />
                Include Sign &amp; Mohar
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={data.showQr}
                  onChange={(e) => updateField('showQr', e.target.checked)}
                />
                Include QR Code
              </label>
            </div>
            {data.showQr && (
              <label className="block pt-1">
                <span className="mb-1 block text-slate-600">Upload Custom QR Image (optional)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') updateField('qrSrc', reader.result);
                    };
                    reader.readAsDataURL(f);
                  }}
                  className="w-full text-xs text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-blue-700"
                />
              </label>
            )}
          </div>

          {savedList.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                Saved Invoices ({savedList.length})
              </div>
              <div className="max-h-44 space-y-1.5 overflow-y-auto">
                {savedList.map((inv) => (
                  <div
                    key={inv._id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const { _id: _omitId, updatedAt: _omitUpd, ...rest } = inv;
                        setData({ ...createExactInvoiceData(), ...rest });
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold text-slate-800">
                        {inv.invoiceNo} — {inv.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.date} · {inv.netPayableAmount}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSavedInvoice(inv._id)}
                      className="p-1 text-red-500 hover:text-red-700"
                      title="Delete saved invoice"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Printable Invoice */}
        <div className="2xl:col-span-8">
          <div className="no-print mb-2 flex items-center justify-between px-1 text-xs text-slate-500">
            <span>Live Printable Preview (A4 Ready)</span>
            <span>Click Print / Save PDF → Save as PDF</span>
          </div>
          <CustomTripInvoice data={data} />
        </div>
      </div>
    </div>
  );
}

