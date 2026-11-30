import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { verifyToken } from "@/lib/jwt";
import { ensureMembershipIndexes, findMembership } from "@/lib/membershipRegistry";

function isStaffRequest(req: Request) {
  const token = req.headers.get("cookie")?.match(/(?:^|;\s*)token=([^;]+)/)?.[1];
  const decoded = token ? verifyToken(token) : null;
  return Boolean(decoded && typeof decoded === "object" && "userId" in decoded && decoded.userId);
}

export async function GET(req: Request) {
  if (!isStaffRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");
  const identity = searchParams.get("id")?.trim() ?? "";
  if ((type !== "member" && type !== "employee") || !identity) {
    return NextResponse.json({ error: "A valid ID type and value are required" }, { status: 400 });
  }

  try {
    await connectDB();
    await ensureMembershipIndexes();
    const startedAt = performance.now();
    const record = await findMembership(type, identity);
    const lookupMs = Math.round(performance.now() - startedAt);
    if (!record) {
      return NextResponse.json({ valid: false, lookupMs }, { status: 404 });
    }
    return NextResponse.json({ ...record, lookupMs });
  } catch (error) {
    console.error("GET /api/membership/lookup error:", error);
    return NextResponse.json({ error: "Could not validate membership ID" }, { status: 500 });
  }
}
