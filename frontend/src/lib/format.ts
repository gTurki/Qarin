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
  INSURER: "شركة تأمين",
  ADMIN: "إدارة المنصة",
};

export const homeFor = (role: Role) =>
  role === "INSURER" ? "/insurer" : role === "ADMIN" ? "/admin" : "/client";

export const date = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { dateStyle: "medium" }).format(new Date(iso)) : "—";

/**
 * Regulatory floors for the unified health policy: maternity is mandatory (min 15,000), dental min 2,000,
 * optical min 400, co-pay at most 20%. Clients may ask for more, never less. The annual limit per member is
 * fixed at 1,000,000 for every policy.
 */
export const RULES = {
  annualLimit: 1000000,
  maternityMin: 15000,
  dentalMin: 2000,
  opticalMin: 400,
  copayOptions: [0, 5, 10, 15, 20],
  capOptions: [50, 100, 150, 200, 250, 300],
};

/** Pharmacy co-pay and the cover flags are fixed by the unified policy, so they are not asked for. */
export const emptyBenefits = (): Benefits => ({
  annualLimit: RULES.annualLimit,
  roomType: "SHARED",
  dentalLimit: RULES.dentalMin,
  opticalLimit: RULES.opticalMin,
  maternityLimit: RULES.maternityMin,
  opCopayPercent: 20,
  opCopayCap: 100,
  pharmacyCopayPercent: null,
  chronicCovered: true,
  preexistingCovered: true,
  worldwideEmergency: false,
});

/** Benefit keys the comparison no longer shows (fixed by the unified policy). */
export const hiddenBenefitKeys = new Set(["pharmacyCopayPercent", "chronicCovered", "preexistingCovered", "worldwideEmergency"]);

/** Last year's table of benefits (ToB) per class name, read from the claims file. Hard-coded for the demo. */
export const lastYearToB = (className: string): Benefits => {
  const n = className.trim().toUpperCase();
  const top = n === "VIP" || n.includes("(A)") || n === "A" || n.endsWith(" A");
  const mid = n === "B" || n.includes("(B)") || n.endsWith(" B");
  return {
    ...emptyBenefits(),
    annualLimit: RULES.annualLimit,
    roomType: n === "VIP" ? "SUITE" : top ? "PRIVATE" : mid ? "SEMI_PRIVATE" : "SHARED",
    dentalLimit: n === "VIP" ? 8000 : top ? 5000 : mid ? 3000 : 2000,
    opticalLimit: n === "VIP" ? 2000 : top ? 1500 : mid ? 800 : 400,
    maternityLimit: n === "VIP" ? 30000 : top ? 25000 : 15000,
    opCopayPercent: n === "VIP" ? 0 : top ? 10 : 20,
    opCopayCap: n === "VIP" ? 0 : top ? 50 : 100,
  };
};

/** "فئة X" for a class name, or the name itself when it already reads "الفئة A". */
export const ofClass = (name: string) => (/^ال?فئة\s/.test(name) ? name.replace(/^ال?فئة\s+/, "الفئة ") : `فئة ${name}`);
/** "لفئة X", or "للفئة A" when the name already starts with "الفئة". */
export const forClass = (name: string) => (/^ال?فئة\s/.test(name) ? name.replace(/^ال?فئة\s+/, "للفئة ") : `لفئة ${name}`);
