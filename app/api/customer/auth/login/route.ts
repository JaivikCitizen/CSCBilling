import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Customer from "@/models/Customer";
import { comparePassword } from "@/lib/auth";
import { signToken } from "@/lib/jwt";
import { CUSTOMER_COOKIE } from "@/lib/customerAuth";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function buildPhoneCandidates(input: string): string[] {
  const stripped = input.replace(/[\s()-]/g, "");
  const digits = stripped.replace(/\D/g, "");
  const candidates = new Set<string>();
  if (stripped) candidates.add(stripped);
  if (digits) candidates.add(digits);
  if (digits.length > 10) {
    const last10 = digits.slice(-10);
    candidates.add(last10);
    candidates.add(`+91${last10}`);
    candidates.add(`91${last10}`);
  } else if (digits.length === 10) {
    candidates.add(`+91${digits}`);
    candidates.add(`91${digits}`);
  }
  return Array.from(candidates);
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const body = await req.json().catch(() => null);
    const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!identifier || !password) {
      return NextResponse.json({ error: "Identifier and password required" }, { status: 400 });
    }

    const isEmail = /@/.test(identifier);
    const query = isEmail
      ? { email: new RegExp(`^${escapeRegex(identifier)}$`, "i") }
      : { phone: { $in: buildPhoneCandidates(identifier) } };

    const customer = await Customer.findOne(query).select("+passwordHash");
    if (!customer) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    if (!customer.passwordHash) {
      return NextResponse.json(
        { error: "Password is not set for this account. Please register or set a password first." },
        { status: 403 },
      );
    }

    const ok = await comparePassword(password, customer.passwordHash);
    if (!ok) return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });

    if (customer.status && customer.status !== "active") {
      return NextResponse.json({ error: "Account is not active" }, { status: 403 });
    }

    const token = signToken({
      customerId: customer._id,
      role: "customer",
      ...(customer.companyId ? { companyId: customer.companyId } : {}),
    });

    const forwardedProto = req.headers.get("x-forwarded-proto");
    const isHttps = req.nextUrl.protocol === "https:" || forwardedProto === "https";

    const res = NextResponse.json({
      success: true,
      // Returned for the mobile app, which sends it back as a Bearer header.
      // The web flow ignores this and uses the httpOnly cookie set below.
      token,
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
      },
    });
    res.cookies.set(CUSTOMER_COOKIE, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (e) {
    console.error("customer login error", e);
    return NextResponse.json({ error: "Could not sign in" }, { status: 500 });
  }
}
