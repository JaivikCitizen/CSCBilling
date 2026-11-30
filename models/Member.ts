import { model, models, Schema } from "mongoose";

export interface IMember {
  name: string;
  nameKey: string;
  nameTokens: string[];
  memberId: string;
  memberIdKey: string;
  mobileNo: string;
  mobileKey: string;
}

const MemberSchema = new Schema<IMember>(
  {
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    nameTokens: { type: [String], default: [] },
    memberId: { type: String, required: true, trim: true },
    memberIdKey: { type: String, required: true, unique: true },
    mobileNo: { type: String, default: "", trim: true },
    mobileKey: { type: String, default: "" },
  },
  { timestamps: true },
);

MemberSchema.index({ nameKey: 1 });
MemberSchema.index({ nameTokens: 1 });
MemberSchema.index({ mobileKey: 1 });

const Member = models.Member || model<IMember>("Member", MemberSchema);

export default Member;
