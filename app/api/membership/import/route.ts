import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyToken } from "@/lib/jwt";
import {
  ensureMembershipIndexes,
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

export async function POST(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    await ensureMembershipIndexes();
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("type");
    if (kind !== "members" && kind !== "employees") {
      return NextResponse.json({ error: "Choose members or employees" }, { status: 400 });
    }

    const body = await req.json();
    const records = body.records;
    if (!Array.isArray(records) || records.length === 0 || records.length > 500) {
      return NextResponse.json({ error: "Import between 1 and 500 rows per request" }, { status: 400 });
    }

    if (kind === "members") {
      const seen = new Set<string>();
      const operations = [];
      for (let index = 0; index < records.length; index += 1) {
        const row = records[index];
        const name = String(row?.name ?? "").trim();
        const memberId = String(row?.memberId ?? "").trim();
        const memberIdKey = normalizeRegistryCode(memberId);
        if (!name || !memberIdKey) {
          return NextResponse.json({ error: `Row ${index + 1} needs a name and member ID` }, { status: 400 });
        }
        if (seen.has(memberIdKey)) {
          return NextResponse.json({ error: `Duplicate member ID in this batch: ${memberId}` }, { status: 400 });
        }
        seen.add(memberIdKey);
        const mobileNo = String(row?.mobileNo ?? "").trim();
        operations.push({
          updateOne: {
            filter: { memberIdKey },
            update: {
              $set: {
                name,
                nameKey: normalizeRegistryName(name),
                nameTokens: registryNameTokens(name),
                memberId,
                mobileNo,
                mobileKey: normalizeRegistryPhone(mobileNo),
              },
            },
            upsert: true,
          },
        });
      }
      const result = await Member.bulkWrite(operations, { ordered: false });
      return NextResponse.json({
        imported: result.upsertedCount,
        updated: result.modifiedCount,
        matched: result.matchedCount,
      });
    }

    const seen = new Set<string>();
    const operations = [];
    for (let index = 0; index < records.length; index += 1) {
      const row = records[index];
      const name = String(row?.name ?? "").trim();
      const employeeCode = String(row?.employeeCode ?? "").trim();
      const employeeCodeKey = normalizeRegistryCode(employeeCode);
      if (!name || !employeeCodeKey) {
        return NextResponse.json({ error: `Row ${index + 1} needs a name and E-Code` }, { status: 400 });
      }
      if (seen.has(employeeCodeKey)) {
        return NextResponse.json({ error: `Duplicate employee E-Code in this batch: ${employeeCode}` }, { status: 400 });
      }
      seen.add(employeeCodeKey);
      operations.push({
        updateOne: {
          filter: { employeeCodeKey },
          update: {
            $set: {
              name,
              nameKey: normalizeRegistryName(name),
              nameTokens: registryNameTokens(name),
              employeeCode,
              baseStation: String(row?.baseStation ?? "").trim(),
              designation: String(row?.designation ?? "").trim(),
            },
          },
          upsert: true,
        },
      });
    }
    const result = await Employee.bulkWrite(operations, { ordered: false });
    return NextResponse.json({
      imported: result.upsertedCount,
      updated: result.modifiedCount,
      matched: result.matchedCount,
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "A duplicate ID exists in the registry" }, { status: 409 });
    }
    console.error("POST /api/membership/import error:", error);
    return NextResponse.json({ error: "Could not import registry rows" }, { status: 500 });
  }
}
