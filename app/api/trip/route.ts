import { NextResponse } from "next/server"
import { Types } from "mongoose"
import { connectDB } from "@/lib/mongodb"
import Trip from "@/models/Trip"
import Driver from "@/models/Driver"
import Vehicle from "@/models/Vehicle"
import { Customer } from "@/models/Customer"
import { hashPassword } from "@/lib/auth"
import { verifyToken } from "@/lib/jwt"
import { ensureMembershipIndexes, findMembership } from "@/lib/membershipRegistry"
import {
  getTripAmountDue,
  getTripDiscountAmount,
  getTripGstTaxableAmount,
} from "@/lib/tripPricing"

const resolveMembership = async (
  customer: { status?: string; memberId?: string; employeeId?: string } | null,
  requestedMemberId: unknown,
  requestedEmployeeId: unknown,
) => {
  const memberIdInput = String(requestedMemberId ?? "").trim()
  const employeeIdInput = String(requestedEmployeeId ?? "").trim()
  if (memberIdInput && employeeIdInput) {
    return { error: "Provide either a member ID or an employee ID, not both" }
  }

  const active = customer?.status === "active"
  const requestedIdentity = memberIdInput || employeeIdInput
  const fallbackEmployeeId = active ? String(customer?.employeeId ?? "").trim() : ""
  const fallbackMemberId = active ? String(customer?.memberId ?? "").trim() : ""
  const identity = requestedIdentity || fallbackEmployeeId || fallbackMemberId
  if (!identity) {
    return { riderTier: "public" as const, memberId: "", employeeId: "", discountPct: 0 }
  }
  if (customer && !active) {
    return { error: "Membership discounts are only available for active customers" }
  }

  await ensureMembershipIndexes()
  const type = employeeIdInput || (!memberIdInput && fallbackEmployeeId) ? "employee" : "member"
  const match = await findMembership(type, identity)
  if (!match) {
    return { error: `No registered ${type} found with ID ${identity}` }
  }

  return {
    riderTier: match.type === "employee" ? "official" as const : "member" as const,
    memberId: match.type === "member" ? match.identity : "",
    employeeId: match.type === "employee" ? match.identity : "",
    discountPct: match.discountPct,
  }
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const getTripCreateErrorMessage = (error: unknown) => {
  if (error instanceof Error && error.name === "ValidationError") {
    return error.message
  }

  if (
    error
    && typeof error === "object"
    && "code" in error
    && error.code === 11000
  ) {
    const keyValue = "keyValue" in error
      && error.keyValue
      && typeof error.keyValue === "object"
      ? error.keyValue
      : null

    if (keyValue && "phone" in keyValue) {
      return keyValue.phone == null || keyValue.phone === ""
        ? "Customer phone index needs updating to allow optional phone numbers. Run npm run migrate:customer-phone-index once."
        : "A customer with this phone number already exists. Select the existing customer instead."
    }

    return "A record with the same unique value already exists. Check the trip details and try again."
  }

  return process.env.NODE_ENV === "development" && error instanceof Error
    ? error.message
    : "Failed to create trip"
}

/* =========================
   Helper — get companyId from JWT cookie
========================= */
async function getCompanyId(req: Request): Promise<string | null> {
  try {
    const cookieHeader = req.headers.get("cookie") || ""
    const tokenMatch = cookieHeader.match(/token=([^;]+)/)
    const token = tokenMatch?.[1]
    if (token) {
      const decoded = verifyToken(token) as any
      return decoded?.userId || null
    }
  } catch {}
  return null
}

/* =========================
   GET — List Trips
========================= */
export async function GET(req: Request) {
  try {
    await connectDB()

    const companyId = await getCompanyId(req)
    if (!companyId || !Types.ObjectId.isValid(companyId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, Number(searchParams.get("page") || 1))
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 10)))
    const q = (searchParams.get("q") || "").trim()
    const skip = (page - 1) * limit
    const baseFilter = { companyId: new Types.ObjectId(companyId) }
    const listFilter = q
      ? {
          ...baseFilter,
          $or: [
            { tripNumber: new RegExp(escapeRegex(q), "i") },
            { "customer.name": new RegExp(escapeRegex(q), "i") },
            { "customer.phone": new RegExp(escapeRegex(q), "i") },
          ],
        }
      : baseFilter

    const [trips, total, agg] = await Promise.all([
      Trip.find(listFilter)
        .sort({ "timing.tripDate": -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Trip.countDocuments(listFilter),
      Trip.aggregate([
        { $match: baseFilter },
        {
          $group: {
            _id: null,
            activeTrips: {
              $sum: {
                $cond: [{ $in: ["$status", ["pending", "accepted", "ongoing"]] }, 1, 0],
              },
            },
            completedTrips: {
              $sum: {
                $cond: [{ $eq: ["$status", "completed"] }, 1, 0],
              },
            },
            totalRevenue: { $sum: { $ifNull: ["$charges.totalFare", 0] } },
          },
        },
      ]),
    ])

    const summary = agg[0] || { activeTrips: 0, completedTrips: 0, totalRevenue: 0 }

    return NextResponse.json({
      trips,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      stats: {
        totalTrips: total,
        activeTrips: summary.activeTrips || 0,
        completedTrips: summary.completedTrips || 0,
        totalRevenue: Math.round((summary.totalRevenue || 0) * 100) / 100,
      },
    })
  } catch (error) {
    console.error("GET /api/trip error:", error)
    return NextResponse.json({ error: "Failed to fetch trips" }, { status: 500 })
  }
}

/* =========================
   POST — Create Trip
========================= */
export async function POST(req: Request) {
  try {
    await connectDB()

    const companyId = await getCompanyId(req)
    if (!companyId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    /* --- Customer lookup or create --- */
    const customerId = String(body.customer?.id ?? "")
    const memberIdInput = String(body.memberId ?? "").trim()
    const employeeIdInput = String(body.employeeId ?? "").trim()
    if (memberIdInput && employeeIdInput) {
      return NextResponse.json({ error: "Provide either a member ID or an employee ID, not both" }, { status: 400 })
    }

    let customer = customerId && Types.ObjectId.isValid(customerId)
      ? await Customer.findById(customerId)
      : null
    if (customerId && !customer) {
      return NextResponse.json({ error: "Selected customer was not found" }, { status: 400 })
    }

    let customerName = String(body.customer?.name ?? "").trim()
    let customerPhone = String(body.customer?.phone ?? "").replace(/\s+/g, "")
    if (!customer && (memberIdInput || employeeIdInput)) {
      await ensureMembershipIndexes()
      const membershipRecord = await findMembership(
        employeeIdInput ? "employee" : "member",
        employeeIdInput || memberIdInput,
      )
      if (!membershipRecord) {
        return NextResponse.json({ error: "Member or employee ID was not found in the registry" }, { status: 400 })
      }
      customerName ||= membershipRecord.name
      if (!customerPhone && "mobileNo" in membershipRecord) {
        customerPhone = String(membershipRecord.mobileNo || "").replace(/\s+/g, "")
      }
      const identityFilter = employeeIdInput
        ? { employeeId: { $regex: `^${escapeRegex(employeeIdInput)}$`, $options: "i" } }
        : { memberId: { $regex: `^${escapeRegex(memberIdInput)}$`, $options: "i" } }
      customer = await Customer.findOne(identityFilter)
    }
    if (!customer && customerPhone) {
      customer = await Customer.findOne({ phone: customerPhone })
    }
    if (!customerName && !customer?.name) {
      return NextResponse.json({ error: "Customer name is required" }, { status: 400 })
    }

    const membership = await resolveMembership(customer, body.memberId, body.employeeId)
    if ("error" in membership) {
      return NextResponse.json({ error: membership.error }, { status: 400 })
    }

    const chargesInput = body.charges || {}
    const subtotal = Math.max(0, Number(chargesInput.subtotal ?? chargesInput.totalFare ?? body.fare) || 0)
    const waitingCost = Math.max(0, Number(chargesInput.waitingCost ?? body.waitingCost) || 0)
    const additionalServices = Array.isArray(chargesInput.additionalServices)
      ? chargesInput.additionalServices
      : Array.isArray(body.additionalServices) ? body.additionalServices : []
    const discount = getTripDiscountAmount(subtotal, waitingCost, additionalServices, membership.discountPct)
    const gstRate = Number(chargesInput.gstRate) === 5 ? 5 : 0
    const tax = Math.round(getTripGstTaxableAmount(subtotal, discount, additionalServices) * gstRate) / 100
    const grossTotal = Math.max(0, subtotal - discount) + tax
    const clientPaidToDriver = Number(chargesInput.clientPaidToDriver ?? 0)
    if (!Number.isFinite(clientPaidToDriver) || clientPaidToDriver < 0 || clientPaidToDriver > grossTotal) {
      return NextResponse.json({ error: "Amount paid to the driver must be between 0 and the trip total" }, { status: 400 })
    }
    const totalFare = getTripAmountDue(grossTotal, clientPaidToDriver)
    const paymentInput = body.payment || {}
    const paymentMethod = paymentInput.method || body.paymentMethod || "cash"
    const requestedPaymentStatus = paymentInput.status || "pending"
    const paymentStatus = totalFare === 0 ? "paid" : requestedPaymentStatus
    const onlineMethod = paymentInput.onlineMethod || (
      ["upi", "card", "wallet"].includes(paymentMethod) ? paymentMethod : undefined
    )
    let cashAmount = Number(paymentInput.cashAmount) || 0
    let onlineAmount = Number(paymentInput.onlineAmount) || 0

    if (
      !["cash", "upi", "card", "wallet", "mixed"].includes(paymentMethod)
      || !["pending", "paid"].includes(requestedPaymentStatus)
      || (paymentMethod !== "cash" && !["upi", "card", "wallet"].includes(onlineMethod))
    ) {
      return NextResponse.json({ error: "Invalid payment status or method" }, { status: 400 })
    }

    if (paymentStatus === "paid") {
      if (paymentMethod === "cash") {
        cashAmount = totalFare
        onlineAmount = 0
      } else if (paymentMethod !== "mixed") {
        cashAmount = 0
        onlineAmount = totalFare
      } else if (totalFare === 0) {
        cashAmount = 0
        onlineAmount = 0
      } else if (
        cashAmount <= 0
        || onlineAmount <= 0
        || Math.abs(cashAmount + onlineAmount - totalFare) > 0.01
      ) {
        return NextResponse.json({ error: "Cash and online amounts must add up to the trip total" }, { status: 400 })
      }
    } else {
      cashAmount = 0
      onlineAmount = 0
    }

    /* --- Driver & Vehicle --- */
    const driverId = body.driver?.driverId || body.driverId
    const vehicleId = body.vehicle?.vehicleId || body.vehicleId

    const driver = await Driver.findById(driverId)
    const vehicle = await Vehicle.findById(vehicleId)

    if (!driver || !vehicle) {
      return NextResponse.json({ error: "Invalid driver or vehicle" }, { status: 400 })
    }

    if (!customer && customerPhone) {
      customer = await Customer.create({
        companyId,
        name: customerName,
        phone: customerPhone,
        address: body.customer?.address || "",
        passwordHash: await hashPassword(customerPhone),
        ...(membership.memberId ? { memberId: membership.memberId } : {}),
        ...(membership.employeeId ? { employeeId: membership.employeeId } : {}),
      })
    }

    /* --- Create Trip --- */
    const trip = await Trip.create({
      companyId,
      customer: {
        ...(customer ? { id: customer._id } : {}),
        name: customer?.name || customerName,
        phone: customer?.phone || customerPhone,
      },
      ...(membership.memberId ? { memberId: membership.memberId } : {}),
      ...(membership.employeeId ? { employeeId: membership.employeeId } : {}),
      pricing: {
        riderTier: membership.riderTier,
        ...(membership.memberId ? { memberId: membership.memberId } : {}),
        ...(membership.employeeId ? { employeeId: membership.employeeId } : {}),
      },
      driver: {
        driverId: driver._id,
        name: driver.name,
        phone: driver.phone || "",
      },
      vehicle: {
        vehicleId: vehicle._id,
        plate: vehicle.plate,
        model: vehicle.model,
        company: vehicle.company || "",
      },
      route: {
        pickup: body.route?.pickup || body.fromLocation || "",
        dropoff: body.route?.dropoff || body.toLocation || "",
      },
      timing: {
        tripDate: body.timing?.tripDate || body.tripDate || new Date(),
        endDate: body.timing?.endDate || body.timing?.tripDate || body.tripDate || new Date(),
        startTime: body.timing?.startTime || body.tripTime || new Date().toLocaleTimeString("en-IN"),
        endTime: body.timing?.endTime || undefined,
      },
      tripType: body.tripType || "One Way",
      odometer: {
        start: Number(body.odometer?.start ?? body.startOdometer) || 0,
        end: Number(body.odometer?.end ?? body.endOdometer) || 0,
        totalKm: Number(body.odometer?.totalKm ?? body.totalKm) || 0,
      },
      charges: {
        costPerKm: Number(body.charges?.costPerKm) || 20,
        distanceCost: Number(body.charges?.distanceCost ?? body.distanceCost) || 0,
        waitingMinutes: Number(body.charges?.waitingMinutes ?? body.waitingTime) || 0,
        waitingCost: Number(body.charges?.waitingCost ?? body.waitingCost) || 0,
        additionalServices,
        subtotal,
        tax,
        gstRate,
        discount,
        discountRate: membership.discountPct,
        clientPaidToDriver,
        totalFare,
      },
      payment: {
        method: paymentMethod,
        status: paymentStatus,
        onlineMethod,
        cashAmount,
        onlineAmount,
      },
      status: "ongoing",
    })

    /* --- Lock driver & vehicle --- */
    await Driver.findByIdAndUpdate(driver._id, { status: "on-trip" })
    await Vehicle.findByIdAndUpdate(vehicle._id, { status: "in-use" })

    return NextResponse.json({ trip }, { status: 201 })
  } catch (err) {
    console.error("POST /api/trip error:", err)
    return NextResponse.json({ error: getTripCreateErrorMessage(err) }, { status: 500 })
  }
}

/* =========================
   PATCH — Assign a driver and vehicle to an existing trip
========================= */
export async function PATCH(req: Request) {
  try {
    await connectDB()
    const body = await req.json()
    const tripId = String(body._id ?? '')
    const driverId = String(body.driverId ?? '')
    const vehicleId = String(body.vehicleId ?? '')

    if (
      !Types.ObjectId.isValid(tripId) ||
      !Types.ObjectId.isValid(driverId) ||
      !Types.ObjectId.isValid(vehicleId)
    ) {
      return NextResponse.json({ error: "Valid trip, driver and vehicle IDs are required" }, { status: 400 })
    }

    const [trip, driver, vehicle] = await Promise.all([
      Trip.findById(tripId),
      Driver.findById(driverId),
      Vehicle.findById(vehicleId),
    ])

    if (!trip) return NextResponse.json({ error: "Trip not found" }, { status: 404 })
    if (!driver) return NextResponse.json({ error: "Driver not found" }, { status: 404 })
    if (!vehicle) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 })
    if (trip.status === "completed" || trip.status === "cancelled") {
      return NextResponse.json({ error: "A completed or cancelled trip cannot be assigned" }, { status: 409 })
    }
    const currentDriverId = trip.driver?.driverId?.toString()
    const currentVehicleId = trip.vehicle?.vehicleId?.toString()
    const selectedPairMatches =
      driver.vehicleId?.toString() === vehicle._id.toString() &&
      vehicle.assignedDriverId?.toString() === driver._id.toString()
    const singleSidedPairCanBeRepaired =
      (driver.vehicleId?.toString() === vehicle._id.toString() && !vehicle.assignedDriverId) ||
      (vehicle.assignedDriverId?.toString() === driver._id.toString() && !driver.vehicleId)
    const currentTripPairCanBeRepaired =
      currentDriverId === driver._id.toString() &&
      currentVehicleId === vehicle._id.toString() &&
      (!driver.vehicleId || driver.vehicleId.toString() === vehicle._id.toString()) &&
      (!vehicle.assignedDriverId || vehicle.assignedDriverId.toString() === driver._id.toString())

    if (!selectedPairMatches && !singleSidedPairCanBeRepaired && !currentTripPairCanBeRepaired) {
      return NextResponse.json(
        { error: "The selected vehicle is not assigned to this driver" },
        { status: 409 },
      )
    }

    if (driver.status === "on-trip" && currentDriverId !== driver._id.toString()) {
      return NextResponse.json({ error: "The selected driver is not available" }, { status: 409 })
    }
    if (vehicle.status !== "available" && currentVehicleId !== vehicle._id.toString()) {
      return NextResponse.json({ error: "The selected vehicle is not available" }, { status: 409 })
    }

    const updatedTrip = await Trip.findByIdAndUpdate(
      tripId,
      {
        $set: {
          "driver.driverId": driver._id,
          "driver.name": driver.name,
          "driver.phone": driver.phone || "",
          "vehicle.vehicleId": vehicle._id,
          "vehicle.plate": vehicle.plate,
          "vehicle.model": vehicle.model,
          "vehicle.company": vehicle.company || "",
        },
      },
      { new: true, runValidators: true },
    )
    if (!updatedTrip) return NextResponse.json({ error: "Trip not found" }, { status: 404 })

    const releasePrevious = []
    if (currentDriverId && currentDriverId !== driver._id.toString()) {
      const anotherTripUsesDriver = await Trip.exists({
        _id: { $ne: trip._id },
        status: { $in: ["pending", "accepted", "ongoing"] },
        "driver.driverId": trip.driver?.driverId,
      })
      if (!anotherTripUsesDriver) {
        releasePrevious.push(Driver.findByIdAndUpdate(currentDriverId, { status: "available" }))
      }
    }
    if (currentVehicleId && currentVehicleId !== vehicle._id.toString()) {
      const anotherTripUsesVehicle = await Trip.exists({
        _id: { $ne: trip._id },
        status: { $in: ["pending", "accepted", "ongoing"] },
        "vehicle.vehicleId": trip.vehicle?.vehicleId,
      })
      if (!anotherTripUsesVehicle) {
        releasePrevious.push(Vehicle.findByIdAndUpdate(currentVehicleId, { status: "available" }))
      }
    }

    const vehicleLabel = vehicle.plate?.startsWith("PENDING")
      ? vehicle.shortCode || vehicle.name
      : vehicle.plate
    await Promise.all([
      Driver.findByIdAndUpdate(driver._id, {
        $set: { status: "on-trip", vehicleId: vehicle._id, vehicle: vehicleLabel },
      }),
      Vehicle.findByIdAndUpdate(vehicle._id, {
        $set: {
          status: "in-use",
          assignedDriverId: driver._id,
          assignedDriverName: driver.name,
        },
      }),
      ...releasePrevious,
    ])

    return NextResponse.json({ trip: updatedTrip })
  } catch (error) {
    console.error("PATCH /api/trip assignment error:", error)
    return NextResponse.json({ error: "Failed to assign driver and vehicle" }, { status: 500 })
  }
}

/* =========================
   PUT — Update Trip
========================= */
export async function PUT(req: Request) {
  try {
    await connectDB()
    const body = await req.json()

    if (!body._id || !Types.ObjectId.isValid(String(body._id))) {
      return NextResponse.json({ error: "Valid trip ID required" }, { status: 400 })
    }

    const trip = await Trip.findById(body._id)
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 })
    }

    const update: Record<string, unknown> = {}
    if (body.status) update.status = body.status
    const isFormUpdate = Boolean(body.customer || body.driver || body.vehicle || body.route || body.timing || body.odometer || body.charges)

    if (body.payment) {
      const paymentMethod = body.payment.method
      const requestedPaymentStatus = body.payment.status
      const onlineMethod = body.payment.onlineMethod || (
        ["upi", "card", "wallet"].includes(paymentMethod) ? paymentMethod : undefined
      )
      const totalFare = Number(body.charges?.totalFare ?? trip.charges.totalFare) || 0
      const paymentStatus = totalFare === 0 ? "paid" : requestedPaymentStatus
      let cashAmount = Number(body.payment.cashAmount) || 0
      let onlineAmount = Number(body.payment.onlineAmount) || 0

      if (
        !["cash", "upi", "card", "wallet", "mixed"].includes(paymentMethod)
        || !["pending", "paid"].includes(requestedPaymentStatus)
        || (paymentMethod !== "cash" && !["upi", "card", "wallet"].includes(onlineMethod))
      ) {
        return NextResponse.json({ error: "Invalid payment status or method" }, { status: 400 })
      }

      if (paymentStatus === "paid") {
        if (paymentMethod === "cash") {
          cashAmount = totalFare
          onlineAmount = 0
        } else if (paymentMethod !== "mixed") {
          cashAmount = 0
          onlineAmount = totalFare
        } else if (totalFare === 0) {
          cashAmount = 0
          onlineAmount = 0
        } else if (
          cashAmount <= 0
          || onlineAmount <= 0
          || Math.abs(cashAmount + onlineAmount - totalFare) > 0.01
        ) {
          return NextResponse.json({ error: "Cash and online amounts must add up to the trip total" }, { status: 400 })
        }
      } else {
        cashAmount = 0
        onlineAmount = 0
      }

      Object.assign(update, {
        "payment.method": paymentMethod,
        "payment.status": paymentStatus,
        "payment.onlineMethod": onlineMethod || null,
        "payment.cashAmount": cashAmount,
        "payment.onlineAmount": onlineAmount,
      })
    }

    let assignedDriverId: Types.ObjectId | null = null
    let assignedVehicleId: Types.ObjectId | null = null
    let clearCustomerReference = false
    if (isFormUpdate) {
      const customerId = String(body.customer?.id ?? "")
      const driverId = String(body.driver?.driverId ?? "")
      const vehicleId = String(body.vehicle?.vehicleId ?? "")
      if (
        (customerId && !Types.ObjectId.isValid(customerId))
        || !Types.ObjectId.isValid(driverId)
        || !Types.ObjectId.isValid(vehicleId)
      ) {
        return NextResponse.json({ error: "Valid driver and vehicle are required" }, { status: 400 })
      }

      const [customer, driver, vehicle] = await Promise.all([
        customerId ? Customer.findById(customerId) : Promise.resolve(null),
        Driver.findById(driverId),
        Vehicle.findById(vehicleId),
      ])
      if ((customerId && !customer) || !driver || !vehicle) {
        return NextResponse.json({ error: "Selected customer, driver or vehicle was not found" }, { status: 400 })
      }

      const customerPhone = String(body.customer?.phone ?? "").replace(/\s+/g, "")
      const customerName = String(body.customer?.name ?? trip.customer?.name ?? "").trim()
      let linkedCustomer = customer || (customerPhone
        ? await Customer.findOne({ phone: customerPhone })
        : null)
      if (!customerName) {
        return NextResponse.json({ error: "Customer name is required" }, { status: 400 })
      }

      const membership = await resolveMembership(linkedCustomer, body.memberId, body.employeeId)
      if ("error" in membership) {
        return NextResponse.json({ error: membership.error }, { status: 400 })
      }
      const additionalServices = Array.isArray(body.charges?.additionalServices)
        ? body.charges.additionalServices
        : []
      const waitingCost = Math.max(0, Number(body.charges?.waitingCost) || 0)
      const subtotal = Math.max(0, Number(body.charges?.subtotal) || 0)
      const discount = getTripDiscountAmount(subtotal, waitingCost, additionalServices, membership.discountPct)
      const gstRate = Number(body.charges?.gstRate) === 5 ? 5 : 0
      const tax = Math.round(getTripGstTaxableAmount(subtotal, discount, additionalServices) * gstRate) / 100
      const grossTotal = Math.max(0, subtotal - discount) + tax
      const clientPaidToDriver = Number(
        body.charges?.clientPaidToDriver ?? trip.charges.clientPaidToDriver ?? 0,
      )
      if (!Number.isFinite(clientPaidToDriver) || clientPaidToDriver < 0 || clientPaidToDriver > grossTotal) {
        return NextResponse.json({ error: "Amount paid to the driver must be between 0 and the trip total" }, { status: 400 })
      }
      const totalFare = getTripAmountDue(grossTotal, clientPaidToDriver)

      if (!linkedCustomer && customerPhone) {
        linkedCustomer = await Customer.create({
          companyId: trip.companyId,
          name: customerName,
          phone: customerPhone,
          passwordHash: await hashPassword(customerPhone),
          ...(membership.memberId ? { memberId: membership.memberId } : {}),
          ...(membership.employeeId ? { employeeId: membership.employeeId } : {}),
        })
      }

      assignedDriverId = driver._id
      assignedVehicleId = vehicle._id
      clearCustomerReference = !linkedCustomer
      Object.assign(update, {
        ...(linkedCustomer ? { "customer.id": linkedCustomer._id } : {}),
        "customer.name": linkedCustomer?.name || customerName,
        "customer.phone": linkedCustomer?.phone || customerPhone,
        memberId: membership.memberId || null,
        employeeId: membership.employeeId || null,
        "pricing.riderTier": membership.riderTier,
        "pricing.memberId": membership.memberId || null,
        "pricing.employeeId": membership.employeeId || null,
        "driver.driverId": driver._id,
        "driver.name": driver.name,
        "driver.phone": driver.phone || "",
        "vehicle.vehicleId": vehicle._id,
        "vehicle.plate": vehicle.plate,
        "vehicle.model": vehicle.model,
        "vehicle.company": vehicle.company || "",
        "route.pickup": body.route?.pickup || "",
        "route.dropoff": body.route?.dropoff || "",
        "timing.tripDate": body.timing?.tripDate,
        "timing.endDate": body.timing?.endDate || body.timing?.tripDate,
        "timing.startTime": body.timing?.startTime,
        "timing.endTime": body.timing?.endTime || "",
        tripType: body.tripType || "One Way",
        "odometer.start": Number(body.odometer?.start) || 0,
        "odometer.end": Number(body.odometer?.end) || 0,
        "odometer.totalKm": Number(body.odometer?.totalKm) || 0,
        "charges.costPerKm": Number(body.charges?.costPerKm) || 20,
        "charges.distanceCost": Number(body.charges?.distanceCost) || 0,
        "charges.waitingMinutes": Number(body.charges?.waitingMinutes) || 0,
        "charges.waitingCost": Number(body.charges?.waitingCost) || 0,
        "charges.additionalServices": additionalServices,
        "charges.subtotal": subtotal,
        "charges.tax": tax,
        "charges.gstRate": gstRate,
        "charges.discount": discount,
        "charges.discountRate": membership.discountPct,
        "charges.clientPaidToDriver": clientPaidToDriver,
        "charges.totalFare": totalFare,
      })
    }

    // When completing, free up driver and vehicle
    if (body.status === "completed") {
      await Driver.findByIdAndUpdate(trip.driver.driverId, {
        $set: { status: "available" },
        ...(trip.status !== "completed" ? { $inc: { trips: 1 } } : {}),
      })
      await Vehicle.findByIdAndUpdate(trip.vehicle.vehicleId, { status: "available" })
    }

    const updatedTrip = await Trip.findByIdAndUpdate(
      body._id,
      {
        $set: update,
        ...(clearCustomerReference ? { $unset: { "customer.id": 1 } } : {}),
      },
      { new: true, runValidators: true },
    )
    if (!updatedTrip) return NextResponse.json({ error: "Trip not found" }, { status: 404 })

    if (isFormUpdate && body.status !== "completed" && assignedDriverId && assignedVehicleId) {
      const previousDriverId = String(trip.driver?.driverId ?? "")
      const previousVehicleId = String(trip.vehicle?.vehicleId ?? "")
      const releases: Promise<unknown>[] = []
      if (previousDriverId && previousDriverId !== String(assignedDriverId)) {
        const stillAssigned = await Trip.exists({
          _id: { $ne: trip._id },
          status: { $in: ["pending", "accepted", "ongoing"] },
          "driver.driverId": trip.driver?.driverId,
        })
        if (!stillAssigned) {
          releases.push(Driver.findByIdAndUpdate(previousDriverId, { status: "available" }).exec())
        }
      }
      if (previousVehicleId && previousVehicleId !== String(assignedVehicleId)) {
        const stillAssigned = await Trip.exists({
          _id: { $ne: trip._id },
          status: { $in: ["pending", "accepted", "ongoing"] },
          "vehicle.vehicleId": trip.vehicle?.vehicleId,
        })
        if (!stillAssigned) {
          releases.push(Vehicle.findByIdAndUpdate(previousVehicleId, { status: "available" }).exec())
        }
      }
      await Promise.all([
        Driver.findByIdAndUpdate(assignedDriverId, { status: "on-trip" }),
        Vehicle.findByIdAndUpdate(assignedVehicleId, { status: "in-use" }),
        ...releases,
      ])
    }

    return NextResponse.json(updatedTrip)
  } catch (error) {
    console.error("PUT /api/trip error:", error)
    return NextResponse.json({ error: "Failed to update trip" }, { status: 500 })
  }
}

/* =========================
   DELETE — Delete Trip
========================= */
export async function DELETE(req: Request) {
  try {
    await connectDB()
    const body = await req.json()

    if (!body.id) {
      return NextResponse.json({ error: "Trip ID required" }, { status: 400 })
    }

    const trip = await Trip.findById(body.id)
    if (trip && trip.status === "ongoing") {
      await Driver.findByIdAndUpdate(trip.driver.driverId, { status: "available" })
      await Vehicle.findByIdAndUpdate(trip.vehicle.vehicleId, { status: "available" })
    }

    await Trip.findByIdAndDelete(body.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/trip error:", error)
    return NextResponse.json({ error: "Failed to delete trip" }, { status: 500 })
  }
}
