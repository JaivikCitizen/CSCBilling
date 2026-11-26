import { NextResponse } from "next/server"
import mongoose from "mongoose"
import { connectDB } from "@/lib/mongodb"
import { Customer } from "@/models/Customer"
import { hashPassword } from "@/lib/auth"

/* =========================
   GET — List Customers
========================= */
export async function GET() {
  try {
    await connectDB()

    const customers = await Customer.find()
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
export async function POST(req: Request) {
  try {
    await connectDB()
    const body = await req.json()
    const phone = String(body.phone ?? "").replace(/\s+/g, "")

    const existing = await Customer.findOne({
      phone,
    })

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

    const customer = await Customer.create({
      name: body.name,
      phone,
      email: body.email,
      address: body.address,
      memberId: body.memberId,
      idProof: body.idProof,
      feedback: body.feedback,
      status: body.status || "active",
      ...(password ? { passwordHash: await hashPassword(password) } : {}),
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

    const updates = { ...body }
    delete updates.password
    delete updates.passwordHash
    if (body.phone !== undefined) {
      updates.phone = String(body.phone).replace(/\s+/g, "")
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
