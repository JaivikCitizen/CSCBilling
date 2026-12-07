'use client';

import React from 'react';

export interface SchoolInvoiceItem {
  id: string;
  description: string;
  vehicleInfo: string;
  period: string;
  kmRate: string;
  amount: number;
}

export interface SchoolInvoiceData {
  companyName: string;
  gstin: string;
  email: string;
  phone: string;
  address: string;
  invoiceTitle: string;
  invoiceNo: string;
  invoiceDate: string;
  billingPeriod: string;
  schoolCode: string;
  attn: string;
  showSchoolCode?: boolean;
  showAttn?: boolean;
  recipientTitle: string;
  schoolNameAddress: string;
  items: SchoolInvoiceItem[];
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  paymentNote: string;
  paymentTerms?: string;
  showTerms?: boolean;
  signatoryCompany: string;
  showStamp?: boolean;
  showQr?: boolean;
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  const parts: string[] = [];
  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitWords(rest));
  return parts.join(' ').trim();
}

export function amountToIndianWords(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `Rupees ${rupeeWords} and ${twoDigitWords(paise)} Paise Only`;
  }
  return `Rupees ${rupeeWords} Only`;
}

export function SchoolInvoice({ data }: { data: SchoolInvoiceData }) {
  const totalAmount = data.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const fmt = (n: number) =>
    '₹' + (Number(n) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtShort = (n: number) =>
    '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN') + '/-';

  const formattedDate = data.invoiceDate
    ? (() => {
        const parsed = new Date(data.invoiceDate);
        if (Number.isNaN(parsed.getTime())) return data.invoiceDate;
        return parsed.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      })()
    : '—';

  const paymentNoteText = data.paymentNote?.trim()
    ? data.paymentNote.replace(/\{\{AMOUNT\}\}/g, fmtShort(totalAmount))
    : `Please arrange to credit the outstanding amount of ${fmtShort(totalAmount)} at the earliest via Cheque, NEFT/RTGS, or Direct Bank Transfer to our official business account.`;

  return (
    <div
      id="school-invoice-content"
      className="bg-white overflow-hidden"
      style={{
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        fontSize: '12.5px',
        color: '#0F172A',
        borderRadius: '14px',
        border: '1px solid #E2E8F0',
        boxShadow: '0 10px 30px -5px rgba(15, 23, 42, 0.08)',
      }}
    >
      {/* Top Accent Bar */}
      <div style={{ height: '6px', background: 'linear-gradient(90deg, #0F172A 0%, #1E40AF 60%, #2563EB 100%)' }} />

      {/* ===== HEADER ===== */}
      <div
        className="school-inv-header"
        style={{
          padding: '20px 28px 16px',
          borderBottom: '1.5px solid #E2E8F0',
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', marginBottom: '6px' }}>
          <img
            src="/logo2.png"
            alt="CSC Travels Logo"
            style={{ width: '56px', height: '56px', objectFit: 'contain' }}
          />
          <div style={{ textAlign: 'left' }}>
            <h1 style={{ fontSize: '20px', fontWeight: '800', color: '#1E3A8A', letterSpacing: '0.02em', margin: 0, lineHeight: 1.2 }}>
              {data.companyName}
            </h1>
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px', lineHeight: 1.45 }}>
              <span>GSTIN: <strong style={{ color: '#0F172A' }}>{data.gstin}</strong></span>
              {' | '}
              <span>Email: {data.email}</span>
              {' | '}
              <span>Phone: {data.phone}</span>
            </div>
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '1px' }}>
              {data.address}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'inline-block',
            marginTop: '8px',
            padding: '5px 18px',
            borderRadius: '999px',
            background: '#EFF6FF',
            border: '1px solid #BFDBFE',
            fontSize: '12px',
            fontWeight: '800',
            color: '#1E40AF',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}
        >
          {data.invoiceTitle || 'INVOICE FOR VEHICLE RENTAL SERVICES'}
        </div>
      </div>

      {/* ===== BODY ===== */}
      <div className="school-inv-body" style={{ padding: '18px 28px 22px' }}>
        {/* Invoice Meta + Billed To */}
        <div
          className="school-inv-top-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '14px',
            marginBottom: '16px',
          }}
        >
          {/* Billed To */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '12px 14px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '5px' }}>
              Billed To
            </div>
            <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0F172A', lineHeight: 1.4 }}>
              To: {data.recipientTitle || 'The Transport Manager / Management'}
            </div>
            <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px', lineHeight: 1.45, whiteSpace: 'pre-line' }}>
              {data.schoolNameAddress || '—'}
            </div>
          </div>

          {/* Invoice Metadata */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '12px 14px',
              fontSize: '11.5px',
              lineHeight: 1.65,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748B', fontWeight: '600' }}>Invoice No:</span>
              <strong style={{ color: '#0F172A' }}>{data.invoiceNo || '—'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748B', fontWeight: '600' }}>Invoice Date:</span>
              <strong style={{ color: '#0F172A' }}>{formattedDate}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ color: '#64748B', fontWeight: '600' }}>Billing Period:</span>
              <strong style={{ color: '#0F172A', textAlign: 'right' }}>{data.billingPeriod || '—'}</strong>
            </div>
            {(data.showSchoolCode ?? true) &&
              data.schoolCode &&
              data.schoolCode.trim() !== '—' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: '#64748B', fontWeight: '600', whiteSpace: 'nowrap' }}>School Code:</span>
                  <strong style={{ color: '#0F172A', textAlign: 'right' }}>{data.schoolCode}</strong>
                </div>
              )}
            {(data.showAttn ?? true) &&
              data.attn &&
              data.attn.trim() !== '—' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: '#64748B', fontWeight: '600', whiteSpace: 'nowrap' }}>Attn:</span>
                  <strong style={{ color: '#0F172A', textAlign: 'right' }}>{data.attn}</strong>
                </div>
              )}
          </div>
        </div>

        {/* ===== SERVICES TABLE ===== */}
        <div
          className="school-inv-table-wrap"
          style={{
            border: '1px solid #CBD5E1',
            borderRadius: '10px',
            overflow: 'hidden',
            marginBottom: '14px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '7%' }} />
              <col style={{ width: '35%' }} />
              <col style={{ width: '18%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '14%' }} />
            </colgroup>
            <thead>
              <tr style={{ background: '#0F172A', color: '#FFFFFF' }}>
                <th style={{ padding: '9px 8px', textAlign: 'center', fontSize: '10px', fontWeight: '700' }}>S.No.</th>
                <th style={{ padding: '9px 10px', textAlign: 'left', fontSize: '10px', fontWeight: '700' }}>Description of Service</th>
                <th style={{ padding: '9px 8px', textAlign: 'left', fontSize: '10px', fontWeight: '700' }}>Vehicle Type & Reg. No.</th>
                <th style={{ padding: '9px 8px', textAlign: 'left', fontSize: '10px', fontWeight: '700' }}>Period</th>
                <th style={{ padding: '9px 8px', textAlign: 'center', fontSize: '10px', fontWeight: '700' }}>Km/rate</th>
                <th style={{ padding: '9px 10px', textAlign: 'right', fontSize: '10px', fontWeight: '700' }}>Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, idx) => (
                <tr
                  key={item.id}
                  style={{
                    background: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                  }}
                >
                  <td style={{ padding: '9px 8px', textAlign: 'center', fontSize: '11.5px', fontWeight: '600', color: '#64748B', verticalAlign: 'top' }}>
                    {idx + 1}
                  </td>
                  <td style={{ padding: '9px 10px', fontSize: '11.5px', color: '#0F172A', lineHeight: 1.45, whiteSpace: 'pre-line', verticalAlign: 'top' }}>
                    {item.description || '—'}
                  </td>
                  <td style={{ padding: '9px 8px', fontSize: '11.5px', color: '#334155', lineHeight: 1.4, whiteSpace: 'pre-line', verticalAlign: 'top' }}>
                    {item.vehicleInfo || '—'}
                  </td>
                  <td style={{ padding: '9px 8px', fontSize: '11.5px', color: '#334155', lineHeight: 1.4, verticalAlign: 'top' }}>
                    {item.period || '—'}
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'center', fontSize: '11.5px', color: '#334155', verticalAlign: 'top' }}>
                    {item.kmRate || '—'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'right', fontSize: '12px', fontWeight: '700', color: '#0F172A', verticalAlign: 'top' }}>
                    {fmt(Number(item.amount) || 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Total Amount Demanded Highlight */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 16px',
              background: 'linear-gradient(135deg, #DBEAFE 0%, #EFF6FF 100%)',
              borderTop: '2px solid #1E40AF',
            }}
          >
            <div style={{ fontSize: '11px', color: '#1E3A8A', fontWeight: '600' }}>
              <span style={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700' }}>Amount in Words: </span>
              <span style={{ color: '#0F172A', fontWeight: '700' }}>{amountToIndianWords(totalAmount)}</span>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '14px' }}>
              <div style={{ fontSize: '9.5px', fontWeight: '800', color: '#1E40AF', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Total Amount Demanded
              </div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#0F172A', lineHeight: 1.15 }}>
                {fmt(totalAmount)}
              </div>
            </div>
          </div>
        </div>

        {/* ===== TERMS & CONDITIONS (above Payment Terms) ===== */}
        {(data.showTerms ?? true) && data.paymentTerms && data.paymentTerms.trim() !== '' && (
          <div
            style={{
              border: '1px solid #CBD5E1',
              borderRadius: '10px',
              overflow: 'hidden',
              marginBottom: '12px',
            }}
          >
            <div
              style={{
                background: '#F1F5F9',
                padding: '7px 14px',
                fontSize: '11px',
                fontWeight: '800',
                color: '#0F172A',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                borderBottom: '1px solid #CBD5E1',
              }}
            >
              Terms &amp; Conditions
            </div>
            <div
              style={{
                padding: '9px 14px',
                background: '#FFFFFF',
                fontSize: '10.5px',
                lineHeight: 1.55,
                color: '#334155',
              }}
            >
              {data.paymentTerms
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line, idx) => (
                  <div key={idx} style={{ marginBottom: '2px' }}>
                    • {line}
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ===== PAYMENT TERMS & ACCOUNT DETAILS ===== */}
        <div
          className="school-inv-bank"
          style={{
            border: '1px solid #CBD5E1',
            borderRadius: '10px',
            overflow: 'hidden',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              background: '#F1F5F9',
              padding: '7px 14px',
              fontSize: '11px',
              fontWeight: '800',
              color: '#0F172A',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              borderBottom: '1px solid #CBD5E1',
            }}
          >
            Payment Terms &amp; Account Details
          </div>
          {paymentNoteText && (
            <div
              style={{
                padding: '8px 14px',
                fontSize: '11px',
                color: '#334155',
                lineHeight: 1.5,
                background: '#F8FAFC',
                borderBottom: '1px solid #E2E8F0',
              }}
            >
              {paymentNoteText}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '10px 14px',
              fontSize: '11.5px',
            }}
          >
            <div style={{ lineHeight: 1.7, flex: '1 1 260px' }}>
              <div>
                <span style={{ color: '#64748B' }}>Account Name: </span>
                <strong style={{ color: '#0F172A' }}>{data.accountName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748B' }}>Bank Name: </span>
                <strong style={{ color: '#0F172A' }}>{data.bankName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748B' }}>Account Number: </span>
                <strong style={{ color: '#0F172A' }}>{data.accountNumber}</strong>
              </div>
              <div>
                <span style={{ color: '#64748B' }}>IFSC Code: </span>
                <strong style={{ color: '#0F172A' }}>{data.ifscCode}</strong>
              </div>
            </div>

            {(data.showQr ?? true) && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  background: '#FFFFFF',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/scanner.jpeg"
                  alt="UPI Payment QR Code"
                  style={{
                    width: '74px',
                    height: '74px',
                    objectFit: 'contain',
                    backgroundColor: '#FFFFFF',
                    filter: 'contrast(1.2)',
                  }}
                />
                <div style={{ lineHeight: 1.35 }}>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#15803D', letterSpacing: '0.04em' }}>
                    SCAN TO PAY
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748B', marginTop: '2px' }}>
                    UPI / QR Instant
                    <br />
                    Payment Accepted
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ===== AUTHORIZED SIGNATORY ===== */}
        <div
          className="school-inv-footer"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            paddingTop: '10px',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#64748B' }}>
            Subject to Patna Jurisdiction • Computer-generated invoice
          </div>
          <div style={{ textAlign: 'right', minWidth: '220px' }}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: '#0F172A', marginBottom: (data.showStamp ?? true) ? '4px' : '34px' }}>
              Authorized Signatory
            </div>
            {(data.showStamp ?? true) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '2px' }}>
                <img
                  src="/stamp-signature.jpg"
                  alt="Authorized Sign and Stamp"
                  style={{
                    width: '120px',
                    height: '80px',
                    objectFit: 'contain',
                    mixBlendMode: 'multiply',
                  }}
                />
              </div>
            )}
            <div style={{ borderTop: '1.5px solid #0F172A', paddingTop: '5px' }}>
              <div style={{ fontSize: '10.5px', color: '#64748B' }}>(Seal & Signature)</div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#0F172A', marginTop: '1px' }}>
                For {data.signatoryCompany || 'CSC Travel Services Private Limited'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
