import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { verifyToken } from "@/lib/jwt";
import {
  ensureMembershipIndexes,
  escapeRegex,
  normalizeRegistryCode,
  normalizeRegistryName,
  normalizeRegistryPhone,
  registryNameTokens,
  type RegistryKind,
} from "@/lib/membershipRegistry";
import Member from "@/models/Member";
import Employee from "@/models/Employee";

function isStaffRequest(req: Request) {
  const token = req.headers.get("cookie")?.match(/(?:^|;\s*)token=([^;]+)/)?.[1];
  const decoded = token ? verifyToken(token) : null;
  return Boolean(decoded && typeof decoded === "object" && "userId" in decoded && decoded.userId);
}

function getKind(value: string | null): RegistryKind | null {
  return value === "members" || value === "employees" ? value : null;
}

function duplicateResponse(error: unknown) {
  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    return NextResponse.json({ error: "This ID is already in the registry" }, { status: 409 });
  }
  console.error("Membership registry error:", error);
  return NextResponse.json({ error: "Membership registry request failed" }, { status: 500 });
}

export async function GET(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    await ensureMembershipIndexes();

    const { searchParams } = new URL(req.url);
    const kind = getKind(searchParams.get("type"));
    if (!kind) return NextResponse.json({ error: "Choose members or employees" }, { status: 400 });

    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 50));
    const normalizedName = normalizeRegistryName(query);
    const normalizedCode = normalizeRegistryCode(query);
    const normalizedPhone = normalizeRegistryPhone(query);
    const prefix = (value: string) => ({ $regex: `^${escapeRegex(value)}` });
    const searchFilters = kind === "members"
      ? [
          ...(normalizedCode ? [{ memberIdKey: prefix(normalizedCode) }] : []),
          ...(normalizedName
            ? [
                { nameKey: prefix(normalizedName) },
                { nameTokens: prefix(normalizedName) },
                { nameKey: { $regex: escapeRegex(normalizedName) } },
              ]
            : []),
          ...(normalizedPhone ? [{ mobileKey: prefix(normalizedPhone) }] : []),
        ]
      : [
          ...(normalizedCode ? [{ employeeCodeKey: prefix(normalizedCode) }] : []),
          ...(normalizedName
            ? [
                { nameKey: prefix(normalizedName) },
                { nameTokens: prefix(normalizedName) },
                { nameKey: { $regex: escapeRegex(normalizedName) } },
                { baseStation: { $regex: `^${escapeRegex(query)}`, $options: "i" } },
              ]
            : []),
        ];
    const filter = !query ? {} : searchFilters.length ? { $or: searchFilters } : { _id: { $exists: false } };

    const startedAt = performance.now();
    const Model = kind === "members" ? Member : Employee;
    const [rows, total] = await Promise.all([
      Model.find(filter)
        .sort(kind === "members" ? { memberIdKey: 1 } : { employeeCodeKey: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Model.countDocuments(filter),
    ]);

    return NextResponse.json({
      rows,
      total,
      page,
      limit,
      queryMs: Math.round(performance.now() - startedAt),
    });
  } catch (error) {
    return duplicateResponse(error);
  }
}

export async function POST(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    await ensureMembershipIndexes();

    const { searchParams } = new URL(req.url);
    const kind = getKind(searchParams.get("type"));
    if (!kind) return NextResponse.json({ error: "Choose members or employees" }, { status: 400 });
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const identity = kind === "members"
      ? String(body.memberId ?? "").trim()
      : String(body.employeeCode ?? "").trim();
    if (!name || !identity) {
      return NextResponse.json({ error: "Name and ID are required" }, { status: 400 });
    }

    const data = kind === "members"
      ? {
          name,
          nameKey: normalizeRegistryName(name),
          nameTokens: registryNameTokens(name),
          memberId: identity,
          memberIdKey: normalizeRegistryCode(identity),
          mobileNo: String(body.mobileNo ?? "").trim(),
          mobileKey: normalizeRegistryPhone(body.mobileNo),
        }
      : {
          name,
          nameKey: normalizeRegistryName(name),
          nameTokens: registryNameTokens(name),
          employeeCode: identity,
          employeeCodeKey: normalizeRegistryCode(identity),
          baseStation: String(body.baseStation ?? "").trim(),
          designation: String(body.designation ?? "").trim(),
        };
    const Model = kind === "members" ? Member : Employee;
    const row = await Model.create(data);
    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    return duplicateResponse(error);
  }
}

export async function PUT(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    await ensureMembershipIndexes();

    const { searchParams } = new URL(req.url);
    const kind = getKind(searchParams.get("type"));
    const body = await req.json();
    const id = String(body._id ?? "");
    if (!kind || !Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "A valid registry type and record ID are required" }, { status: 400 });
    }
    const name = String(body.name ?? "").trim();
    const identity = kind === "members"
      ? String(body.memberId ?? "").trim()
      : String(body.employeeCode ?? "").trim();
    if (!name || !identity) {
      return NextResponse.json({ error: "Name and ID are required" }, { status: 400 });
    }

    const updates = kind === "members"
      ? {
          name,
          nameKey: normalizeRegistryName(name),
          nameTokens: registryNameTokens(name),
          memberId: identity,
          memberIdKey: normalizeRegistryCode(identity),
          mobileNo: String(body.mobileNo ?? "").trim(),
          mobileKey: normalizeRegistryPhone(body.mobileNo),
        }
      : {
          name,
          nameKey: normalizeRegistryName(name),
          nameTokens: registryNameTokens(name),
          employeeCode: identity,
          employeeCodeKey: normalizeRegistryCode(identity),
          baseStation: String(body.baseStation ?? "").trim(),
          designation: String(body.designation ?? "").trim(),
        };
    const Model = kind === "members" ? Member : Employee;
    const row = await Model.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    if (!row) return NextResponse.json({ error: "Registry record not found" }, { status: 404 });
    return NextResponse.json(row);
  } catch (error) {
    return duplicateResponse(error);
  }
}

export async function DELETE(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const kind = getKind(searchParams.get("type"));
    const id = searchParams.get("id") ?? "";
    if (!kind || !Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "A valid registry type and record ID are required" }, { status: 400 });
    }
    const Model = kind === "members" ? Member : Employee;
    const result = await Model.findByIdAndDelete(id);
    if (!result) return NextResponse.json({ error: "Registry record not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return duplicateResponse(error);
  }
}
