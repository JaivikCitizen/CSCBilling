import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { requireSession } from '@/lib/apiAuth';
import TripInvoiceRecord from '@/models/TripInvoiceRecord';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = requireSession(req);
  if ('response' in auth) return auth.response;

  try {
    const { id } = await ctx.params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    }

    await connectDB();
    const deleted = await TripInvoiceRecord.findOneAndDelete({
      _id: id,
      companyId: auth.companyId,
    });
    if (!deleted) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/trip-invoice/[id] failed:', err);
    return NextResponse.json({ error: 'Failed to delete trip invoice' }, { status: 500 });
  }
}
