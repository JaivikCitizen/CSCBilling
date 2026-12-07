import { Schema, model, models } from 'mongoose';

const TripInvoiceRowSchema = new Schema(
  {
    slNo: Number,
    particulars: String,
    sac: String,
    qtyUnit: String,
    rate: String,
    amount: String,
  },
  { _id: false },
);

const TripInvoiceRecordSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'CompanyAdmin', required: true, index: true },
    title: { type: String, default: 'TRIP INVOICE' },
    companyName: { type: String, default: '' },
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    gstin: { type: String, default: '' },
    invoiceNo: { type: String, required: true, trim: true },
    date: { type: String, default: '' },
    statusBadge: { type: String, default: '' },
    paymentStatusBadge: { type: String, default: '' },
    customerName: { type: String, default: '' },
    customerAddress: { type: String, default: '' },
    customerGstin: { type: String, default: '' },
    mobile: { type: String, default: '' },
    tripType: { type: String, default: '' },
    vehicle: { type: String, default: '' },
    paymentMode: { type: String, default: '' },
    pickup: { type: String, default: '' },
    drop: { type: String, default: '' },
    routeBadge: { type: String, default: '' },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    startTime: { type: String, default: '' },
    endTime: { type: String, default: '' },
    kmStart: { type: String, default: '' },
    kmEnd: { type: String, default: '' },
    totalDistance: { type: String, default: '' },
    totalDuration: { type: String, default: '' },
    rows: { type: [TripInvoiceRowSchema], default: [] },
    subtotalLabel: { type: String, default: 'Total' },
    subtotalAmount: { type: String, default: '' },
    gstLabel: { type: String, default: 'GST @ 5%' },
    gstAmount: { type: String, default: '' },
    grandTotalLabel: { type: String, default: 'Grand Total' },
    grandTotalAmount: { type: String, default: '' },
    netPayableLabel: { type: String, default: 'NET PAYABLE' },
    netPayableAmount: { type: String, default: '' },
    summaryPill1: { type: String, default: '' },
    summaryPill2: { type: String, default: '' },
    notes: { type: [String], default: [] },
    jurisdiction: { type: String, default: 'Patna' },
    accountName: { type: String, default: '' },
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    showStamp: { type: Boolean, default: true },
    showQr: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'tripinvoicerecords' },
);

TripInvoiceRecordSchema.index({ companyId: 1, invoiceNo: 1 }, { unique: true });

const TripInvoiceRecord =
  models.TripInvoiceRecord || model('TripInvoiceRecord', TripInvoiceRecordSchema);
export default TripInvoiceRecord;
