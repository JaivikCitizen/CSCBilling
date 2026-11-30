import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import CompanyAdmin from '@/models/CompanyAdmin';
import { verifyToken } from '@/lib/jwt';

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    const token = req.cookies.get('token')?.value;
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const payload: any = verifyToken(token);
    if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = await CompanyAdmin.findById(payload.userId).select('-passwordHash').lean();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return NextResponse.json({ user: {
      id: user._id,
      role: user.role,
      companyName: user.companyName,
      adminEmail: user.adminEmail,
      adminFullName: user.adminFullName || '',
      gstNumber: user.gstNumber || '',
    } });
  } catch (error) {
    console.error('Me error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await connectDB();

    const token = req.cookies.get('token')?.value;
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const payload: any = verifyToken(token);
    if (!payload?.userId || !Types.ObjectId.isValid(String(payload.userId))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    if (!body || typeof body.gstNumber !== 'string') {
      return NextResponse.json({ error: 'GSTIN must be a string' }, { status: 400 });
    }

    const gstNumber = body.gstNumber.trim().toUpperCase();
    const gstPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
    if (gstNumber && !gstPattern.test(gstNumber)) {
      return NextResponse.json({ error: 'Invalid GSTIN format' }, { status: 400 });
    }

    const user = await CompanyAdmin.findByIdAndUpdate(
      payload.userId,
      { $set: { gstNumber } },
      { new: true, runValidators: true },
    ).select('-passwordHash').lean();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return NextResponse.json({
      user: {
        id: user._id,
        role: user.role,
        companyName: user.companyName,
        adminEmail: user.adminEmail,
        adminFullName: user.adminFullName || '',
        gstNumber: user.gstNumber || '',
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    return NextResponse.json({ error: 'Failed to update GSTIN' }, { status: 500 });
  }
}