import { NextResponse } from "next/server"
import { Types } from "mongoose"
import { connectDB } from "@/lib/mongodb"
import Trip from "@/models/Trip"
import Driver from "@/models/Driver"
import Vehicle from "@/models/Vehicle"
import { Customer } from "@/models/Customer"
import { verifyToken } from "@/lib/jwt"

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

    const { searchParams } = new URL(req.url)
    const page = Number(searchParams.get("page") || 1)
    const limit = Number(searchParams.get("limit") || 50)
    const skip = (page - 1) * limit

    const [trips, total] = await Promise.all([
      Trip.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Trip.countDocuments(),
    ])

    return NextResponse.json({ trips, total, page, limit })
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
    const totalFare = Number(body.charges?.totalFare ?? body.fare) || 0
    const paymentInput = body.payment || {}
    const paymentMethod = paymentInput.method || body.paymentMethod || "cash"
    const paymentStatus = paymentInput.status || "pending"
    const onlineMethod = paymentInput.onlineMethod || (
      ["upi", "card", "wallet"].includes(paymentMethod) ? paymentMethod : undefined
    )
    let cashAmount = Number(paymentInput.cashAmount) || 0
    let onlineAmount = Number(paymentInput.onlineAmount) || 0

    if (
      !["cash", "upi", "card", "wallet", "mixed"].includes(paymentMethod)
      || !["pending", "paid"].includes(paymentStatus)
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

    /* --- Customer lookup or create --- */
    const customerId = body.customer?.id
    let customer = customerId && Types.ObjectId.isValid(String(customerId))
      ? await Customer.findById(customerId)
      : await Customer.findOne({ phone: body.customer?.phone })
    if (!customer) {
      customer = await Customer.create({
        name: body.customer?.name || "Guest",
        phone: body.customer?.phone || "",
        address: body.customer?.address || "",
      })
    }

    /* --- Driver & Vehicle --- */
    const driverId = body.driver?.driverId || body.driverId
    const vehicleId = body.vehicle?.vehicleId || body.vehicleId

    const driver = await Driver.findById(driverId)
    const vehicle = await Vehicle.findById(vehicleId)

    if (!driver || !vehicle) {
      return NextResponse.json({ error: "Invalid driver or vehicle" }, { status: 400 })
    }

    /* --- Create Trip --- */
    const trip = await Trip.create({
      companyId,
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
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
        startTime: body.timing?.startTime || body.tripTime || new Date().toLocaleTimeString("en-IN"),
        endTime: body.timing?.endTime || undefined,
      },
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
        additionalServices: body.charges?.additionalServices || body.additionalServices || [],
        subtotal: Number(body.charges?.subtotal ?? body.fare) || 0,
        totalFare: Number(body.charges?.totalFare ?? body.fare) || 0,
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
    return NextResponse.json({ error: "Failed to create trip" }, { status: 500 })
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
      const paymentStatus = body.payment.status
      const onlineMethod = body.payment.onlineMethod || (
        ["upi", "card", "wallet"].includes(paymentMethod) ? paymentMethod : undefined
      )
      const totalFare = Number(body.charges?.totalFare ?? trip.charges.totalFare) || 0
      let cashAmount = Number(body.payment.cashAmount) || 0
      let onlineAmount = Number(body.payment.onlineAmount) || 0

      if (
        !["cash", "upi", "card", "wallet", "mixed"].includes(paymentMethod)
        || !["pending", "paid"].includes(paymentStatus)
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
    if (isFormUpdate) {
      const customerId = String(body.customer?.id ?? "")
      const driverId = String(body.driver?.driverId ?? "")
      const vehicleId = String(body.vehicle?.vehicleId ?? "")
      if (
        !Types.ObjectId.isValid(customerId)
        || !Types.ObjectId.isValid(driverId)
        || !Types.ObjectId.isValid(vehicleId)
      ) {
        return NextResponse.json({ error: "Valid customer, driver and vehicle are required" }, { status: 400 })
      }

      const [customer, driver, vehicle] = await Promise.all([
        Customer.findById(customerId),
        Driver.findById(driverId),
        Vehicle.findById(vehicleId),
      ])
      if (!customer || !driver || !vehicle) {
        return NextResponse.json({ error: "Selected customer, driver or vehicle was not found" }, { status: 400 })
      }

      assignedDriverId = driver._id
      assignedVehicleId = vehicle._id
      Object.assign(update, {
        "customer.id": customer._id,
        "customer.name": customer.name,
        "customer.phone": customer.phone,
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
        "timing.startTime": body.timing?.startTime,
        "timing.endTime": body.timing?.endTime || "",
        "odometer.start": Number(body.odometer?.start) || 0,
        "odometer.end": Number(body.odometer?.end) || 0,
        "odometer.totalKm": Number(body.odometer?.totalKm) || 0,
        "charges.costPerKm": Number(body.charges?.costPerKm) || 20,
        "charges.distanceCost": Number(body.charges?.distanceCost) || 0,
        "charges.waitingMinutes": Number(body.charges?.waitingMinutes) || 0,
        "charges.waitingCost": Number(body.charges?.waitingCost) || 0,
        "charges.additionalServices": body.charges?.additionalServices || [],
        "charges.subtotal": Number(body.charges?.subtotal) || 0,
        "charges.totalFare": Number(body.charges?.totalFare) || 0,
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
      { $set: update },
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
