import Member from "@/models/Member";
import Employee from "@/models/Employee";
import { RATE_CARD } from "@/lib/rateCard";

export type RegistryKind = "members" | "employees";
export type MembershipType = "member" | "employee";

export const normalizeRegistryCode = (value: unknown) =>
  String(value ?? "").trim().toLocaleUpperCase();

export const normalizeRegistryName = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/g, " ");

export const registryNameTokens = (value: unknown) =>
  normalizeRegistryName(value).split(/[^a-z0-9]+/).filter(Boolean);

export const normalizeRegistryPhone = (value: unknown) =>
  String(value ?? "").replace(/\D/g, "");

export const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let indexesReady: Promise<void> | null = null;

export function ensureMembershipIndexes() {
  if (!indexesReady) {
    indexesReady = Promise.all([Member.createIndexes(), Employee.createIndexes()])
      .then(() => undefined)
      .catch((error) => {
        indexesReady = null;
        throw error;
      });
  }
  return indexesReady;
}

export async function findMembership(
  type: MembershipType,
  identity: unknown,
) {
  const identityKey = normalizeRegistryCode(identity);
  if (!identityKey) return null;

  if (type === "member") {
    const member = await Member.findOne({ memberIdKey: identityKey })
      .select("name memberId mobileNo")
      .lean();
    return member
      ? {
          valid: true as const,
          type,
          identity: member.memberId,
          name: member.name,
          mobileNo: member.mobileNo,
          discountPct: RATE_CARD.discounts.member.pct,
        }
      : null;
  }

  const employee = await Employee.findOne({ employeeCodeKey: identityKey })
    .select("name employeeCode baseStation designation")
    .lean();
  return employee
    ? {
        valid: true as const,
        type,
        identity: employee.employeeCode,
        name: employee.name,
        baseStation: employee.baseStation,
        designation: employee.designation,
        discountPct: RATE_CARD.discounts.official.pct,
      }
    : null;
}
