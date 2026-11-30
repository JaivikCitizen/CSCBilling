import { model, models, Schema } from "mongoose";

export interface IEmployee {
  name: string;
  nameKey: string;
  nameTokens: string[];
  baseStation: string;
  employeeCode: string;
  employeeCodeKey: string;
  designation: string;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    nameTokens: { type: [String], default: [] },
    baseStation: { type: String, default: "", trim: true },
    employeeCode: { type: String, required: true, trim: true },
    employeeCodeKey: { type: String, required: true, unique: true },
    designation: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

EmployeeSchema.index({ nameKey: 1 });
EmployeeSchema.index({ nameTokens: 1 });

const Employee = models.Employee || model<IEmployee>("Employee", EmployeeSchema);

export default Employee;
