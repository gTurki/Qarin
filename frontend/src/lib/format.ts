import type { Benefits, Role, RoomType, RfqStatus } from "./types";

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const money = (v: number | null | undefined) => (v == null ? "—" : nf.format(v));
export const sar = (v: number | null | undefined) => (v == null ? "—" : `${nf.format(v)} ريال`);

export const roomLabels: Record<RoomType, string> = {
  WARD: "جناح عام",
  SHARED: "غرفة مشتركة",
  SEMI_PRIVATE: "غرفة شبه خاصة",
  PRIVATE: "غرفة خاصة",
  SUITE: "جناح",
};

export const statusLabels: Record<RfqStatus, string> = {
  DRAFT: "مسودة",
  OPEN: "مفتوح للتسعير",
  CLOSED: "مغلق",
  AWARDED: "تمت الترسية",
};

export const roleLabels: Record<Role, string> = {
  CLIENT: "صاحب عمل",
  BROKER: "وسيط",
  INSURER: "شركة تأمين",
  REGULATOR: "هيئة التأمين",
};

export const homeFor = (role: Role) =>
  role === "INSURER" ? "/insurer" : role === "REGULATOR" ? "/regulator" : "/client";

export const date = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { dateStyle: "medium" }).format(new Date(iso)) : "—";

export const emptyBenefits = (): Benefits => ({
  annualLimit: 1000000,
  roomType: "SHARED",
  dentalLimit: 2000,
  opticalLimit: 800,
  maternityLimit: 15000,
  opCopayPercent: 20,
  opCopayCap: 100,
  pharmacyCopayPercent: 20,
  chronicCovered: true,
  preexistingCovered: true,
  worldwideEmergency: false,
});
