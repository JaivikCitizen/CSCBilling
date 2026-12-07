'use client';

import React from 'react';

export interface CustomTripInvoiceRow {
  slNo: number;
  particulars: string;
  sac: string;
  qtyUnit: string;
  rate: string;
  amount: string;
}

export interface CustomTripInvoiceData {
  title: string;
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  gstin: string;
  invoiceNo: string;
  date: string;
  statusBadge: string;
  paymentStatusBadge: string;
  customerName: string;
  customerAddress: string;
  customerGstin: string;
  mobile: string;
  tripType: string;
  vehicle: string;
  paymentMode: string;
  pickup: string;
  drop: string;
  routeBadge: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  kmStart: string;
  kmEnd: string;
  totalDistance: string;
  totalDuration: string;
  rows: CustomTripInvoiceRow[];
  subtotalLabel: string;
  subtotalAmount: string;
  gstLabel: string;
  gstAmount: string;
  grandTotalLabel: string;
  grandTotalAmount: string;
  netPayableLabel: string;
  netPayableAmount: string;
  summaryPill1: string;
  summaryPill2: string;
  notes: string[];
  jurisdiction: string;
  accountName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  showStamp: boolean;
  showQr: boolean;
  qrSrc?: string;
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
}

function intToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  const parts: string[] = [];
  if (crore) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigits(rest));
  return parts.join(' ');
}

function amountToWords(raw: string): string {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val) || val < 0) return '';
  const rupees = Math.floor(val);
  const paise = Math.round((val - rupees) * 100);
  const rupeeText = `Rupees ${intToIndianWords(rupees)}`;
  if (paise > 0) return `${rupeeText} and ${twoDigits(paise)} Paise Only`;
  return `${rupeeText} Only`;
}

export function CustomTripInvoice({ data }: { data: CustomTripInvoiceData }) {
  const netWords = amountToWords(data.netPayableAmount);

  return (
    <div
      className="custom-trip-invoice mx-auto w-full max-w-[820px] overflow-hidden rounded-xl bg-white text-slate-900 shadow-sm"
      style={{
        border: '1px solid #E2E8F0',
        fontFamily: 'Inter, Arial, Helvetica, sans-serif',
        fontSize: '12px',
      }}
    >
      {/* Top Blue Accent Bar */}
      <div
        style={{
          height: '6px',
          background: 'linear-gradient(90deg, #1E3A8A 0%, #2563EB 50%, #1E3A8A 100%)',
        }}
      />

      <div className="custom-trip-invoice-body" style={{ padding: '12px 18px 14px' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '14px',
            paddingBottom: '12px',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: '1 1 400px' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                flexShrink: 0,
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                backgroundColor: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '4px',
              }}
            >
              <img
                src="/logo2.png"
                alt="CSC Travels Logo"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '17px',
                  fontWeight: 800,
                  color: '#0F172A',
                  letterSpacing: '0.01em',
                  lineHeight: 1.2,
                }}
              >
                {data.companyName}
              </div>
              <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                <div>{data.addressLine1}</div>
                <div>{data.addressLine2}</div>
              </div>
              <div
                style={{
                  display: 'inline-block',
                  marginTop: '5px',
                  padding: '2px 8px',
                  borderRadius: '5px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#F8FAFC',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: '#1E293B',
                }}
              >
                GSTIN: {data.gstin}
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div
              style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: '8px',
                border: '1px solid #BFDBFE',
                backgroundColor: '#EFF6FF',
                color: '#1D4ED8',
                fontSize: '11.5px',
                fontWeight: 800,
                letterSpacing: '0.06em',
              }}
            >
              {data.title}
            </div>
            <div style={{ marginTop: '7px', fontSize: '11.5px', color: '#475569', lineHeight: 1.5 }}>
              <div>
                Invoice No:{' '}
                <strong style={{ color: '#0F172A', fontWeight: 700 }}>{data.invoiceNo}</strong>
              </div>
              <div>
                Invoice Date:{' '}
                <strong style={{ color: '#0F172A', fontWeight: 700 }}>{data.date}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Billed To & Trip Info */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.35fr 1fr',
            gap: '10px',
            marginTop: '10px',
          }}
        >
          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '9px',
              padding: '9px 12px',
            }}
          >
            <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.06em', marginBottom: '3px' }}>
              BILLED TO
            </div>
            <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
              {data.customerName}
            </div>
            {data.customerAddress && (
              <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '2px', lineHeight: 1.35 }}>
                {data.customerAddress}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '11px', color: '#334155', marginTop: '4px' }}>
              {data.customerGstin && (
                <span>GST: <strong>{data.customerGstin}</strong></span>
              )}
              {data.mobile && (
                <span>Phone: <strong>{data.mobile}</strong></span>
              )}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '9px',
              padding: '9px 12px',
            }}
          >
            <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.06em', marginBottom: '3px' }}>
              TRIP INFO
            </div>
            <div style={{ fontSize: '11.5px', color: '#334155', lineHeight: 1.55 }}>
              <div>Trip Type: <strong style={{ color: '#0F172A' }}>{data.tripType}</strong></div>
              <div>Vehicle: <strong style={{ color: '#0F172A' }}>{data.vehicle}</strong></div>
              {data.paymentMode && data.paymentMode.trim() !== '—' && (
                <div>Payment Mode: <strong style={{ color: '#0F172A' }}>{data.paymentMode}</strong></div>
              )}
            </div>
          </div>
        </div>

        {/* Pickup & Drop */}
        <div
          style={{
            marginTop: '8px',
            border: '1px solid #E2E8F0',
            borderRadius: '9px',
            padding: '8px 14px',
            backgroundColor: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#16A34A', letterSpacing: '0.05em' }}>
              ● PICKUP LOCATION
            </div>
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0F172A', marginTop: '1px' }}>
              {data.pickup}
            </div>
          </div>

          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <div style={{ color: '#94A3B8', fontSize: '13px', lineHeight: 1 }}>→</div>
            {data.routeBadge && (
              <div
                style={{
                  marginTop: '2px',
                  padding: '1px 8px',
                  borderRadius: '999px',
                  backgroundColor: '#EFF6FF',
                  color: '#1D4ED8',
                  fontSize: '10px',
                  fontWeight: 700,
                }}
              >
                {data.routeBadge}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right', minWidth: 0 }}>
            <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#DC2626', letterSpacing: '0.05em' }}>
              DROP LOCATION ●
            </div>
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0F172A', marginTop: '1px' }}>
              {data.drop}
            </div>
          </div>
        </div>

        {/* Date / Time / KM Grid — only show fields that have data */}
        {(() => {
          const metaItems = (
            [
              ['START DATE', data.startDate],
              ['END DATE', data.endDate],
              ['START TIME', data.startTime],
              ['END TIME', data.endTime],
              ['KM START', data.kmStart],
              ['KM END', data.kmEnd],
              ['TOTAL DISTANCE', data.totalDistance],
              ['TOTAL DURATION', data.totalDuration],
            ] as const
          ).filter(([, val]) => Boolean(val && val.trim() !== '' && val.trim() !== '—'));

          if (metaItems.length === 0) return null;

          return (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(metaItems.length, 4)}, minmax(0, 1fr))`,
                gap: '8px',
                marginTop: '8px',
              }}
            >
              {metaItems.map(([label, val]) => (
                <div
                  key={label}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    padding: '5px 10px',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748B', letterSpacing: '0.04em' }}>
                    {label}
                  </div>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F172A', marginTop: '1px' }}>
                    {val}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Dark Header Particulars Table */}
        <div
          style={{
            marginTop: '10px',
            borderRadius: '9px',
            border: '1px solid #CBD5E1',
            overflow: 'hidden',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}>
                <th style={{ padding: '7px 10px', width: '36px', textAlign: 'left', fontSize: '10.5px', fontWeight: 700 }}>
                  #
                </th>
                <th style={{ padding: '7px 10px', textAlign: 'left', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  PARTICULARS
                </th>
                <th style={{ padding: '7px 8px', width: '72px', textAlign: 'center', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  SAC
                </th>
                <th style={{ padding: '7px 8px', width: '90px', textAlign: 'center', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  QTY / UNIT
                </th>
                <th style={{ padding: '7px 8px', width: '95px', textAlign: 'center', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  RATE
                </th>
                <th style={{ padding: '7px 12px', width: '105px', textAlign: 'right', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  AMOUNT
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.slNo} style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}>
                  <td style={{ padding: '6px 10px', color: '#64748B' }}>{row.slNo}</td>
                  <td style={{ padding: '6px 10px', fontWeight: 500, color: '#0F172A' }}>{row.particulars}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', color: '#64748B' }}>{row.sac || '—'}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', color: '#334155' }}>{row.qtyUnit || '—'}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', color: '#334155' }}>{row.rate || '—'}</td>
                  <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                    {row.amount}
                  </td>
                </tr>
              ))}

              <tr style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}>
                <td colSpan={5} style={{ padding: '5px 12px', textAlign: 'right', color: '#475569' }}>
                  {data.subtotalLabel}
                </td>
                <td style={{ padding: '5px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                  {data.subtotalAmount}
                </td>
              </tr>

              {data.gstAmount && (
                <tr style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}>
                  <td colSpan={5} style={{ padding: '5px 12px', textAlign: 'right', color: '#475569' }}>
                    {data.gstLabel}
                  </td>
                  <td style={{ padding: '5px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                    {data.gstAmount}
                  </td>
                </tr>
              )}

              <tr style={{ borderBottom: '1px solid #CBD5E1', backgroundColor: '#FFFFFF' }}>
                <td colSpan={5} style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                  {data.grandTotalLabel}
                </td>
                <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>
                  {data.grandTotalAmount}
                </td>
              </tr>

              <tr style={{ backgroundColor: '#EFF6FF' }}>
                <td colSpan={5} style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, color: '#1D4ED8', fontSize: '12px' }}>
                  {data.netPayableLabel}
                </td>
                <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 800, color: '#1D4ED8', fontSize: '12.5px' }}>
                  {data.netPayableAmount}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Amount to Pay (with Words) + Bank Details + QR Card */}
        <div
          style={{
            marginTop: '10px',
            border: '1px solid #CBD5E1',
            borderRadius: '10px',
            padding: '10px 14px',
            backgroundColor: '#F8FAFC',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ flex: '1 1 250px', minWidth: 0 }}>
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#1D4ED8', letterSpacing: '0.05em' }}>
              AMOUNT TO PAY (NET PAYABLE)
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: '#0F172A', lineHeight: 1.15, marginTop: '2px' }}>
              {data.netPayableAmount}
            </div>
            {netWords && (
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#334155', marginTop: '3px' }}>
                In Words: <strong style={{ color: '#0F172A' }}>({netWords})</strong>
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
              {data.summaryPill1 && (
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: '5px',
                    backgroundColor: '#E2E8F0',
                    color: '#334155',
                    fontSize: '10.5px',
                    fontWeight: 600,
                  }}
                >
                  {data.summaryPill1}
                </span>
              )}
              {data.summaryPill2 && (
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: '5px',
                    backgroundColor: '#EFF6FF',
                    color: '#1D4ED8',
                    fontSize: '10.5px',
                    fontWeight: 600,
                  }}
                >
                  {data.summaryPill2}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {data.accountNumber && (
              <div
                style={{
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '7px 11px',
                  backgroundColor: '#FFFFFF',
                  fontSize: '10.5px',
                  lineHeight: 1.5,
                  color: '#334155',
                }}
              >
                <div style={{ fontSize: '9.5px', fontWeight: 800, color: '#1E293B', letterSpacing: '0.04em', marginBottom: '2px' }}>
                  PAYMENT BANK DETAILS
                </div>
                <div>Account Name: <strong style={{ color: '#0F172A' }}>{data.accountName}</strong></div>
                <div>Bank Name: <strong style={{ color: '#0F172A' }}>{data.bankName}</strong></div>
                <div>A/c No.: <strong style={{ color: '#0F172A' }}>{data.accountNumber}</strong></div>
                <div>IFSC Code: <strong style={{ color: '#0F172A' }}>{data.ifscCode}</strong></div>
              </div>
            )}

            {data.showQr && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <img
                  src={data.qrSrc || '/scanner.jpeg'}
                  alt="UPI Payment QR Code"
                  style={{
                    width: '72px',
                    height: '72px',
                    objectFit: 'contain',
                    backgroundColor: '#FFFFFF',
                    filter: 'contrast(1.2)',
                  }}
                />
                <div style={{ lineHeight: 1.35 }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#15803D', letterSpacing: '0.04em' }}>
                    SCAN TO PAY
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748B', marginTop: '2px' }}>
                    UPI / QR Instant
                    <br />
                    Payment Supported
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Terms & Notes */}
        <div
          style={{
            marginTop: '8px',
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '9px',
            padding: '8px 12px',
            fontSize: '10.5px',
            color: '#475569',
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '2px', fontSize: '11px' }}>
            Terms &amp; Notes
          </div>
          {data.notes.map((n, idx) => (
            <div key={idx}>• {n}</div>
          ))}
        </div>

        {/* Footer with Sign & Mohar */}
        <div
          style={{
            marginTop: '10px',
            paddingTop: '8px',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ fontSize: '10.5px', color: '#64748B' }}>
            Subject to <strong style={{ color: '#334155' }}>{data.jurisdiction}</strong> Jurisdiction
          </div>

          <div style={{ textAlign: 'right' }}>
            {data.showStamp && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1px' }}>
                <img
                  src="/stamp-signature.jpg"
                  alt="Authorized Sign and Stamp"
                  style={{
                    width: '116px',
                    height: '76px',
                    objectFit: 'contain',
                    mixBlendMode: 'multiply',
                  }}
                />
              </div>
            )}
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#0F172A' }}>
              For {data.companyName}
            </div>
            <div style={{ fontSize: '10px', color: '#64748B', marginTop: '1px' }}>
              Authorised Signatory
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
