import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireSession } from '@/lib/apiAuth';
import TripInvoiceRecord from '@/models/TripInvoiceRecord';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if ('response' in auth) return auth.response;

  try {
    await connectDB();
    const rows = await TripInvoiceRecord.find({ companyId: auth.companyId })
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();
    return NextResponse.json({ rows });
  } catch (err) {
    console.error('GET /api/trip-invoice failed:', err);
    return NextResponse.json({ error: 'Failed to load trip invoices' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if ('response' in auth) return auth.response;

  try {
    await connectDB();
    const body = await req.json();
    const invoiceNo = String(body.invoiceNo ?? '').trim();
    if (!invoiceNo) {
      return NextResponse.json({ error: 'Invoice No. is required' }, { status: 400 });
    }

    // Do not persist oversized base64 qrSrc; keep DB light.
    const { qrSrc: _qrSrc, _id: _id, companyId: _cid, ...fields } = body;

    const saved = await TripInvoiceRecord.findOneAndUpdate(
      { companyId: auth.companyId, invoiceNo },
      { ...fields, companyId: auth.companyId, invoiceNo },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json(saved);
  } catch (err) {
    console.error('POST /api/trip-invoice failed:', err);
    return NextResponse.json({ error: 'Failed to save trip invoice' }, { status: 500 });
  }
}
