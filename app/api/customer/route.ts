import { NextRequest, NextResponse } from "next/server"
import mongoose from "mongoose"
import { connectDB } from "@/lib/mongodb"
import { Customer } from "@/models/Customer"
import { hashPassword } from "@/lib/auth"
import { ensureMembershipIndexes, findMembership } from "@/lib/membershipRegistry"
import { requireSession } from "@/lib/apiAuth"

const findDuplicateIdentity = (
  memberId: string,
  employeeId: string,
  excludeId?: string,
) => {
  const identityFilters = [
    ...(memberId ? [{ memberId: { $regex: `^${memberId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }] : []),
    ...(employeeId ? [{ employeeId: { $regex: `^${employeeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }] : []),
  ]
  if (!identityFilters.length) return null
  return Customer.findOne({
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    $or: identityFilters,
  }).select("memberId employeeId")
}

/* =========================
   GET — List Customers
========================= */
export async function GET(req: NextRequest) {
  try {
    const auth = requireSession(req)
    if ("response" in auth) return auth.response

    await connectDB()

    const customers = await Customer.find({ companyId: auth.companyId })
      .sort({ createdAt: -1 })
      .lean()

    return NextResponse.json(customers)
  } catch (error) {
    console.error("GET /api/customer error:", error)
    return NextResponse.json(
      { error: "Failed to fetch customers" },
      { status: 500 }
    )
  }
}

/* =========================
   POST — Create Customer
========================= */
export async function POST(req: NextRequest) {
  try {
    const auth = requireSession(req)
    if ("response" in auth) return auth.response

    await connectDB()
    const body = await req.json()
    const phone = String(body.phone ?? "").replace(/\s+/g, "") || undefined
    if (!phone) {
      return NextResponse.json(
        { error: "Mobile number is required to create a customer" },
        { status: 400 }
      )
    }

    const existing = await Customer.findOne({ companyId: auth.companyId, phone })

    if (existing) {
      return NextResponse.json(
        { error: "Customer with this phone already exists" },
        { status: 400 }
      )
    }

    const password = String(body.password ?? "")
    if (password && password.trim().length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      )
    }

    const memberId = String(body.memberId ?? "").trim()
    const employeeId = String(body.employeeId ?? "").trim()
    if (memberId && employeeId) {
      return NextResponse.json(
        { error: "A customer can have either a member ID or an employee ID, not both" },
        { status: 400 }
      )
    }
    if (memberId || employeeId) {
      await ensureMembershipIndexes()
      const [member, employee] = await Promise.all([
        memberId ? findMembership("member", memberId) : null,
        employeeId ? findMembership("employee", employeeId) : null,
      ])
      if (memberId && !member) {
        return NextResponse.json({ error: "Member ID was not found in the member registry" }, { status: 400 })
      }
      if (employeeId && !employee) {
        return NextResponse.json({ error: "Employee ID was not found in the employee registry" }, { status: 400 })
      }
    }
    const duplicateIds = await findDuplicateIdentity(memberId, employeeId)
    if (duplicateIds) {
      return NextResponse.json(
        { error: "This member or employee ID is already assigned to a customer" },
        { status: 400 }
      )
    }

    const defaultPassword = password.trim() || phone
    const customer = await Customer.create({
      companyId: auth.companyId,
      name: body.name,
      ...(phone ? { phone } : {}),
      email: body.email,
      address: body.address,
      memberId,
      employeeId,
      idProof: body.idProof,
      feedback: body.feedback,
      status: body.status || "active",
      passwordHash: await hashPassword(defaultPassword),
    })

    const safeCustomer = customer.toObject()
    delete safeCustomer.passwordHash
    return NextResponse.json(safeCustomer, { status: 201 })
  } catch (error) {
    console.error("POST /api/customer error:", error)
    return NextResponse.json(
      { error: "Failed to create customer" },
      { status: 500 }
    )
  }
}

/* =========================
   PUT — Update Customer
========================= */
export async function PUT(req: Request) {
  try {
    await connectDB()
    const body = await req.json()

    if (!body._id) {
      return NextResponse.json(
        { error: "Customer ID required" },
        { status: 400 }
      )
    }
    const existingCustomer = await Customer.findById(body._id)
    if (!existingCustomer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 })
    }

    const updates = { ...body }
    delete updates.password
    delete updates.passwordHash
    if (body.phone !== undefined) {
      const phone = String(body.phone).replace(/\s+/g, "")
      if (!phone) {
        return NextResponse.json(
          { error: "Mobile number is required for saved customers" },
          { status: 400 }
        )
      }
      updates.phone = phone
    }
    for (const idField of ["memberId", "employeeId"] as const) {
      if (body[idField] !== undefined) {
        updates[idField] = String(body[idField] ?? "").trim()
      }
    }

    const memberId = body.memberId !== undefined
      ? String(body.memberId ?? "").trim()
      : String(existingCustomer.memberId ?? "").trim()
    const employeeId = body.employeeId !== undefined
      ? String(body.employeeId ?? "").trim()
      : String(existingCustomer.employeeId ?? "").trim()
    if (memberId && employeeId) {
      return NextResponse.json(
        { error: "A customer can have either a member ID or an employee ID, not both" },
        { status: 400 }
      )
    }
    if (memberId || employeeId) {
      await ensureMembershipIndexes()
      const [member, employee] = await Promise.all([
        memberId ? findMembership("member", memberId) : null,
        employeeId ? findMembership("employee", employeeId) : null,
      ])
      if (memberId && !member) {
        return NextResponse.json({ error: "Member ID was not found in the member registry" }, { status: 400 })
      }
      if (employeeId && !employee) {
        return NextResponse.json({ error: "Employee ID was not found in the employee registry" }, { status: 400 })
      }
    }
    const duplicateIds = await findDuplicateIdentity(memberId, employeeId, String(body._id))
    if (duplicateIds) {
      return NextResponse.json(
        { error: "This member or employee ID is already assigned to a customer" },
        { status: 400 }
      )
    }

    const password = String(body.password ?? "")
    if (password && password.trim().length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      )
    }
    if (password) {
      updates.passwordHash = await hashPassword(password)
    }

    const updatedCustomer = await Customer.findByIdAndUpdate(
      body._id,
      updates,
      { new: true }
    )

    return NextResponse.json(updatedCustomer)
  } catch (error) {
    console.error("PUT /api/customer error:", error)
    return NextResponse.json(
      { error: "Failed to update customer" },
      { status: 500 }
    )
  }
}

/* =========================
   DELETE — Delete Customer
========================= */
export async function DELETE(req: Request) {
  try {
    await connectDB()
    const body = await req.json()

    if (!body.id) {
      return NextResponse.json(
        { error: "Customer ID required" },
        { status: 400 }
      )
    }

    await Customer.findByIdAndDelete(body.id)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/customer error:", error)
    return NextResponse.json(
      { error: "Failed to delete customer" },
      { status: 500 }
    )
  }
}
