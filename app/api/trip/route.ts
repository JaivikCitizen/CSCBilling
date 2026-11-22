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

    /* --- Customer lookup or create --- */
    let customer = await Customer.findOne({ phone: body.customer?.phone })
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
        tripDate: body.tripDate || new Date(),
        startTime: body.tripTime || new Date().toLocaleTimeString("en-IN"),
      },
      odometer: {
        start: body.startOdometer || 0,
        end: body.endOdometer || 0,
        totalKm: body.totalKm || 0,
      },
      charges: {
        costPerKm: 20,
        distanceCost: body.distanceCost || 0,
        waitingMinutes: Number(body.waitingTime) || 0,
        waitingCost: body.waitingCost || 0,
        additionalServices: body.additionalServices || [],
        subtotal: body.fare || 0,
        totalFare: body.fare || 0,
      },
      payment: {
        method: body.paymentMethod || "cash",
        status: "pending",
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

    if (!body._id) {
      return NextResponse.json({ error: "Trip ID required" }, { status: 400 })
    }

    const update: any = { status: body.status }

    // When completing, free up driver and vehicle
    if (body.status === "completed") {
      const trip = await Trip.findById(body._id)
      if (trip) {
        await Driver.findByIdAndUpdate(trip.driver.driverId, { status: "available" })
        await Vehicle.findByIdAndUpdate(trip.vehicle.vehicleId, { status: "available" })
      }
    }

    const updatedTrip = await Trip.findByIdAndUpdate(body._id, update, { new: true })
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
