'use client';

import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  Plus,
  Trash2,
  Printer,
  Download,
  RotateCcw,
  Sparkles,
  Building2,
  Landmark,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  SchoolInvoice,
  type SchoolInvoiceData,
  type SchoolInvoiceItem,
} from '@/components/ux/SchoolInvoice';
import { PeriodPicker } from '@/components/ui/PeriodPicker';

interface FleetVehicle {
  _id: string;
  name?: string;
  model?: string;
  plate: string;
}

const STORAGE_KEY = 'csc_school_invoice_draft_v5';

const createDefaultData = (): SchoolInvoiceData => ({
  companyName: 'CSC TRAVEL SERVICES PRIVATE LIMITED',
  gstin: '10AAHCC0614L1Z5',
  email: 'booking@csctravels.com',
  phone: '+91 98731 01537',
  address: 'G, A P Villa, Road No. 8, Near SBI ATM, Sanjay Gandhi Nagar, Patna – 800020, Bihar',
  invoiceTitle: 'INVOICE FOR VEHICLE RENTAL SERVICES',
  invoiceNo: 'CSC/2026-27/101',
  invoiceDate: '2026-12-07',
  billingPeriod: 'Dec 7, 2026 to Jan 7, 2027',
  schoolCode: '',
  attn: '',
  showSchoolCode: false,
  showAttn: false,
  recipientTitle: 'VISION EIS CONSULTING PVT. LTD.',
  schoolNameAddress:
    'Office No. 1, 5th Floor, Stellar 1425, Plot No. 5, Sector-142, Noida – 201305, Uttar Pradesh. Mob.: +91-90452 68001',
  items: [
    {
      id: 'item-1',
      description:
        'Monthly Rental Charges for Student Transportation Service\n(Includes Driver Salary, CNG Fuel, Maintenance, and Statutory MV Documents)',
      vehicleInfo: 'Maruti Suzuki Ertiga ZXI CNG\n(BR01PT9764)',
      period: 'Dec 7, 2026 to Jan 7, 2027',
      kmRate: '',
      amount: 50000,
    },
  ],
  accountName: 'CSC Travel Services Private Limited',
  bankName: 'ICICI Bank',
  accountNumber: '413505000807',
  ifscCode: 'ICIC0004135',
  paymentNote:
    'Kindly make the payment via Cheque, NEFT/RTGS, UPI, or Direct Bank Transfer to the account details mentioned below.',
  paymentTerms: [
    "Vehicle rental charges. Professional driver's salary. Fuel expenses up to 2,300 kilometres per month. Regular vehicle maintenance and other agreed maintenance expenses.",
    'Additional Kilometre Charges: Any distance exceeding the monthly running limit of 2,300 kilometres shall be charged at ₹15 per additional kilometre.',
    'Additional Duty Hours: Any duty performed beyond the permitted 10 hours per day shall be charged at ₹350 per additional hour.',
  ].join('\n'),
  showTerms: true,
  signatoryCompany: 'CSC Travel Services Private Limited',
  showStamp: true,
  showQr: true,
});

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition';
const labelClass = 'block text-xs font-semibold text-slate-600 mb-1';

export default function SchoolInvoicePage() {
  const [formData, setFormData] = useState<SchoolInvoiceData>(createDefaultData);
  const [hydrated, setHydrated] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);

  useEffect(() => {
    fetch('/api/vehicle')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setVehicles(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.items)) {
          setFormData({ ...createDefaultData(), ...parsed });
        }
      }
    } catch {
      // Ignore malformed draft
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(formData));
    } catch {
      // Ignore storage quota errors
    }
  }, [formData, hydrated]);

  const updateField = <K extends keyof SchoolInvoiceData>(key: K, value: SchoolInvoiceData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const updateItem = (id: string, patch: Partial<SchoolInvoiceItem>) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const addItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `item-${Date.now()}`,
          description: '',
          vehicleInfo: '',
          period: prev.billingPeriod || '',
          kmRate: '',
          amount: 0,
        },
      ],
    }));
  };

  const removeItem = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((item) => item.id !== id) : prev.items,
    }));
  };

  const handleLoadSample = () => {
    setFormData(createDefaultData());
  };

  const handleResetBlank = () => {
    setFormData((prev) => ({
      ...prev,
      invoiceNo: '',
      invoiceDate: new Date().toISOString().slice(0, 10),
      billingPeriod: '',
      schoolCode: '',
      attn: '',
      schoolNameAddress: '',
      items: [
        {
          id: `item-${Date.now()}`,
          description: '',
          vehicleInfo: '',
          period: '',
          kmRate: '',
          amount: 0,
        },
      ],
    }));
  };

  const totalAmount = formData.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <>
      <style>{`
        @page { size: A4; margin: 8mm; }
        @media print {
          .no-print, aside, header, nav { display: none !important; }
          html, body, .min-h-screen {
            width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #FFFFFF !important;
          }
          .dashboard-content {
            margin-left: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: none !important;
          }
          .school-page-wrap {
            padding-bottom: 0 !important;
          }
          .school-preview-col {
            position: static !important;
            width: 100% !important;
          }
          #school-invoice-content {
            width: 100% !important;
            max-width: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            border: 1px solid #CBD5E1 !important;
            font-size: 11px !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          #school-invoice-content .school-inv-header { padding: 12px 18px 10px !important; }
          #school-invoice-content .school-inv-body { padding: 12px 18px 14px !important; }
          #school-invoice-content .school-inv-top-grid { gap: 10px !important; margin-bottom: 10px !important; }
          #school-invoice-content .school-inv-table-wrap { margin-bottom: 10px !important; }
          #school-invoice-content .school-inv-bank { margin-bottom: 10px !important; }
          #school-invoice-content .school-inv-footer { padding-top: 6px !important; }
        }
      `}</style>

      <div className="school-page-wrap pb-12">
        {/* Page Header & Actions */}
        <div className="no-print mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }}
            >
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">School Invoice Generator</h1>
              <p className="text-xs text-slate-500">
                Enter school &amp; vehicle rental details to generate a printable tax/rental invoice
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Load Sample
            </button>
            <button
              type="button"
              onClick={handleResetBlank}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              Clear Form
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-4 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Save PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition"
              style={{ background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }}
            >
              <Printer className="h-3.5 w-3.5" />
              Print Invoice
            </button>
          </div>
        </div>

        {/* Main Split Layout: Form (Left) + Live Preview (Right) */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* LEFT: Form Controls */}
          <div className="no-print space-y-5 xl:col-span-5">
            {/* School & Invoice Details */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileText className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Invoice &amp; School Details</h2>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Invoice No</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. CSC/2026-27/003"
                    value={formData.invoiceNo}
                    onChange={(e) => updateField('invoiceNo', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelClass}>Invoice Date</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={formData.invoiceDate}
                    onChange={(e) => updateField('invoiceDate', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Billing Period</label>
                  <PeriodPicker
                    value={formData.billingPeriod}
                    onChange={(val) => updateField('billingPeriod', val)}
                    placeholder="Select billing period..."
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600">School Code</label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.showSchoolCode ?? true}
                        onChange={(e) => updateField('showSchoolCode', e.target.checked)}
                      />
                      Show
                    </label>
                  </div>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. 65698 / 330701"
                    value={formData.schoolCode}
                    onChange={(e) => updateField('schoolCode', e.target.value)}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600">Attn (Contact Person)</label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.showAttn ?? true}
                        onChange={(e) => updateField('showAttn', e.target.checked)}
                      />
                      Show
                    </label>
                  </div>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. Mr. Jyoti Prakash"
                    value={formData.attn}
                    onChange={(e) => updateField('attn', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>To (Recipient Title)</label>
                  <input
                    type="text"
                    className={inputClass}
                    placeholder="e.g. The Transport Manager / Management"
                    value={formData.recipientTitle}
                    onChange={(e) => updateField('recipientTitle', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>School Name &amp; Address</label>
                  <textarea
                    rows={2}
                    className={inputClass}
                    placeholder="e.g. Shemford Futuristic School Udaini, Patna – 804453, Bihar"
                    value={formData.schoolNameAddress}
                    onChange={(e) => updateField('schoolNameAddress', e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Line Items */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Service Charges</h2>
                  <p className="text-[11px] text-slate-500">
                    Total Demanded: <strong className="text-blue-700">₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </button>
              </div>

              <div className="space-y-4">
                {formData.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Item #{idx + 1}</span>
                      {formData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>

                    <div>
                      <label className={labelClass}>Description of Service</label>
                      <textarea
                        rows={2}
                        className={inputClass}
                        placeholder="Monthly Rental Charges for Student Transportation Service..."
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className={labelClass}>Vehicle Type &amp; Reg. No.</label>
                        {vehicles.length > 0 && (
                          <select
                            className={`${inputClass} mb-1.5`}
                            value={
                              vehicles.find(
                                (v) =>
                                  item.vehicleInfo.includes(v.plate) && v.plate,
                              )?._id || ''
                            }
                            onChange={(e) => {
                              const selected = vehicles.find((v) => v._id === e.target.value);
                              if (selected) {
                                const label = selected.name || selected.model || 'Vehicle';
                                updateItem(item.id, {
                                  vehicleInfo: `${label}\n(${selected.plate})`,
                                });
                              } else if (e.target.value === '') {
                                updateItem(item.id, { vehicleInfo: '' });
                              }
                            }}
                          >
                            <option value="">-- Select Vehicle --</option>
                            {vehicles.map((v) => (
                              <option key={v._id} value={v._id}>
                                {v.name || v.model} ({v.plate})
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Maruti Eeco (BR01PT5795)"
                          value={item.vehicleInfo}
                          onChange={(e) => updateItem(item.id, { vehicleInfo: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Period</label>
                        <PeriodPicker
                          value={item.period}
                          onChange={(val) => updateItem(item.id, { period: val })}
                          placeholder="Select item period..."
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Km / Rate (Optional)</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="e.g. 120 km @ ₹15"
                          value={item.kmRate}
                          onChange={(e) => updateItem(item.id, { kmRate: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Amount (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={inputClass}
                          placeholder="0.00"
                          value={item.amount === 0 ? '' : item.amount}
                          onChange={(e) =>
                            updateItem(item.id, { amount: parseFloat(e.target.value) || 0 })
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Collapsible Company & Bank Settings */}
            <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-bold text-slate-900">
                    Company Header &amp; Bank Account Details
                  </span>
                </div>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>

              {showAdvanced && (
                <div className="border-t border-slate-100 p-5 space-y-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Building2 className="h-3.5 w-3.5" />
                    Company Info
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Company Name</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.companyName}
                        onChange={(e) => updateField('companyName', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Invoice Title</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.invoiceTitle}
                        onChange={(e) => updateField('invoiceTitle', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>GSTIN</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.gstin}
                        onChange={(e) => updateField('gstin', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Phone</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Email</label>
                      <input
                        type="email"
                        className={inputClass}
                        value={formData.email}
                        onChange={(e) => updateField('email', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Company Address</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.address}
                        onChange={(e) => updateField('address', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Landmark className="h-3.5 w-3.5" />
                    Bank Account Details
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Account Name</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.accountName}
                        onChange={(e) => updateField('accountName', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Bank Name</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.bankName}
                        onChange={(e) => updateField('bankName', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Account Number</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.accountNumber}
                        onChange={(e) => updateField('accountNumber', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>IFSC Code</label>
                      <input
                        type="text"
                        className={inputClass}
                        value={formData.ifscCode}
                        onChange={(e) => updateField('ifscCode', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Payment Request Note (use {'{{AMOUNT}}'} for auto total)</label>
                      <textarea
                        rows={2}
                        className={inputClass}
                        value={formData.paymentNote}
                        onChange={(e) => updateField('paymentNote', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-slate-600">
                          Terms &amp; Conditions
                        </label>
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.showTerms ?? true}
                              onChange={(e) => updateField('showTerms', e.target.checked)}
                            />
                            Show Terms
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const current = (formData.paymentTerms ?? '')
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean);
                              updateField('paymentTerms', [...current, ''].join('\n'));
                              updateField('showTerms', true);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Plus className="h-3 w-3" /> Add term
                          </button>
                        </div>
                      </div>
                      {(formData.showTerms ?? true) && (
                        <div className="space-y-2">
                          {(formData.paymentTerms ?? '')
                            .split('\n')
                            .map((term, idx, arr) => (
                              <div key={idx} className="flex items-start gap-1.5">
                                <textarea
                                  rows={2}
                                  className={inputClass}
                                  placeholder="Enter term..."
                                  value={term}
                                  onChange={(e) => {
                                    const next = [...arr];
                                    next[idx] = e.target.value.replace(/\n/g, ' ');
                                    updateField('paymentTerms', next.join('\n'));
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = arr.filter((_, i) => i !== idx);
                                    updateField('paymentTerms', next.join('\n'));
                                  }}
                                  className="mt-1.5 rounded p-1.5 text-red-500 hover:bg-red-50"
                                  title="Remove term"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center gap-5">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.showStamp ?? true}
                          onChange={(e) => updateField('showStamp', e.target.checked)}
                        />
                        Include Sign &amp; Mohar (Stamp)
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.showQr ?? true}
                          onChange={(e) => updateField('showQr', e.target.checked)}
                        />
                        Include QR Scanner
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT: Live Printable Invoice Preview */}
          <div className="school-preview-col xl:col-span-7 xl:sticky xl:top-20">
            <div className="no-print mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live Invoice Preview (A4 Print Ready)
              </span>
              <span className="text-xs text-slate-400">
                Click Print Invoice → Save as PDF
              </span>
            </div>
            <SchoolInvoice data={formData} />
          </div>
        </div>
      </div>
    </>
  );
}
