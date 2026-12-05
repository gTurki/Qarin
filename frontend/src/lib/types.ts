export type Role = "CLIENT" | "INSURER" | "ADMIN";
export type RoomType = "WARD" | "SHARED" | "SEMI_PRIVATE" | "PRIVATE" | "SUITE";
export type RfqStatus = "DRAFT" | "OPEN" | "CLOSED" | "AWARDED";

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  companyId: number | null;
  companyName: string | null;
  insurerId: number | null;
  insurerName: string | null;
  mustChangePassword: boolean;
}

export interface Hospital {
  id: number;
  nameEn: string;
  nameAr: string;
  city: string;
  type: string;
  tier: number;
}

export interface Insurer {
  id: number;
  nameAr: string;
  nameEn: string;
  color: string;
}

export interface Benefits {
  annualLimit: number | null;
  roomType: RoomType | null;
  dentalLimit: number | null;
  opticalLimit: number | null;
  maternityLimit: number | null;
  opCopayPercent: number | null;
  opCopayCap: number | null;
  pharmacyCopayPercent: number | null;
  chronicCovered: boolean | null;
  preexistingCovered: boolean | null;
  worldwideEmergency: boolean | null;
}

export interface RfqClass {
  id: number;
  name: string;
  benefits: Benefits;
  hospitals: Hospital[];
  employees: number;
  spouses: number;
  children: number;
  seniors: number;
  totalMembers: number;
  pickedQuoteId: number | null;
}

export interface Rfq {
  id: number;
  reference: string;
  title: string;
  status: RfqStatus;
  revision: number;
  companyName: string;
  sector: string;
  city: string;
  policyStart: string | null;
  deadline: string | null;
  notes: string | null;
  claimsFileName: string | null;
  claimsFrom: string | null;
  claimsTo: string | null;
  censusReview: string | null;
  createdAt: string;
  publishedAt: string | null;
  classes: RfqClass[];
  totalMembers: number;
  quotesCount: number;
  awardedQuoteId: number | null;
  myQuoteSubmitted: boolean | null;
  /** Insurers that started pricing and have not sent an offer yet (client view). */
  pricingCount: number;
  /** Insurer view: this insurer started pricing (unlocks census and claims). */
  pricingStarted: boolean | null;
  totalEmployees: number;
  claimsMonths: number;
  /** The company is insured today (it attached a claims history): a renewal rather than a new policy. */
  renewal: boolean;
  pricingDueOn?: string | null;
  revealedClient?: { name: string; crNumber: string | null; contactName: string | null; contactEmail: string | null } | null;
}

export interface QuoteClass {
  id: number;
  rfqClassId: number;
  rfqClassName: string;
  insurerClassName: string | null;
  networkName: string | null;
  benefits: Benefits;
  hospitals: Hospital[];
  rateEmployee: number | null;
  rateSpouse: number | null;
  rateChild: number | null;
  rateSenior: number | null;
}

export interface Quote {
  id: number;
  rfqId: number;
  rfqReference: string;
  rfqTitle: string;
  companyName: string;
  insurer: Insurer;
  status: "SUBMITTED" | "WITHDRAWN" | "ACCEPTED" | "REJECTED";
  validityDays: number;
  exclusions: string | null;
  notes: string | null;
  submittedAt: string;
  classes: QuoteClass[];
  totalPremium: number;
  rfqRevision: number;
  membersAtSubmit: number;
  currentRevision: number;
  currentMembers: number;
  stale: boolean;
  negotiationRequested: boolean;
  negotiationNote: string | null;
  offerFileName: string | null;
  rfqStatus: RfqStatus;
  pickedClasses: number;
  totalClasses: number;
}

export interface Profile {
  id: number;
  name: string;
  crNumber: string | null;
  sector: string | null;
  city: string | null;
  foundedOn: string | null;
  ageMonths: number;
  requiredClaimsMonths: number;
  exemptFromThirtyMonths: boolean;
  complete: boolean;
}

export interface ClaimsYear {
  label: string;
  premium: number;
  claimsPaid: number;
  lossRatioPercent: number;
}

export interface ClaimsSummary {
  fileName: string;
  currentInsurer: string;
  from: string;
  to: string;
  months: number;
  policyStart: string;
  members: number;
  claimsPaid: number;
  premium: number;
  lossRatioPercent: number;
  years: ClaimsYear[];
  extractedByAi: boolean;
}

export type Severity = "RED" | "ORANGE" | "GREEN";
export type CellStatus = "MATCH" | "BETTER" | "WORSE" | "MISSING";

export interface Flag {
  severity: Severity;
  category: string;
  className: string | null;
  messageAr: string;
}

export interface BenefitCell {
  key: string;
  labelAr: string;
  requested: string;
  offered: string;
  status: CellStatus;
}

export interface HospitalCell {
  hospitalId: number;
  nameAr: string;
  nameEn: string;
  city: string;
  requested: boolean;
  included: boolean;
}

export interface ClassComparison {
  rfqClassId: number;
  className: string;
  insurerClassName: string | null;
  networkName: string | null;
  premium: number;
  requestedMembers: number;
  coveredMembers: number;
  benefits: BenefitCell[];
  hospitals: HospitalCell[];
  picked: boolean;
}

export interface QuoteComparison {
  quoteId: number;
  insurer: Insurer;
  totalPremium: number;
  vat: number;
  totalWithVat: number;
  requestedMembers: number;
  coveredMembers: number;
  perMember: number;
  complianceScore: number;
  redFlags: number;
  orangeFlags: number;
  rankByTotal: number;
  rankByPerMember: number;
  classes: ClassComparison[];
  flags: Flag[];
  exclusions: string | null;
  notes: string | null;
  awarded: boolean;
  rfqRevision: number;
  membersAtSubmit: number;
  stale: boolean;
  negotiationRequested: boolean;
  negotiationNote: string | null;
}

export interface Comparison {
  rfq: Rfq;
  quotes: QuoteComparison[];
  cheapestTotalQuoteId: number | null;
  cheapestPerMemberQuoteId: number | null;
  recommendedQuoteId: number | null;
  headlineAr: string;
}

export interface HospitalDemand {
  hospitalId: number;
  nameAr: string;
  nameEn: string;
  city: string;
  requests: number;
}

export interface MarketInsights {
  totalRfqs: number;
  openRfqs: number;
  totalClasses: number;
  totalMembers: number;
  avgAnnualLimit: number | null;
  avgDentalLimit: number | null;
  avgOpticalLimit: number | null;
  avgMaternityLimit: number | null;
  avgOpCopayPercent: number | null;
  roomTypeShare: Record<string, number>;
  chronicCoveredPct: number;
  topHospitals: HospitalDemand[];
}

export interface RegulatorOverview {
  market: MarketInsights;
  totalQuotes: number;
  awardedRfqs: number;
  avgPremiumPerMember: number;
  avgCompliance: number;
  gapsCaughtBeforeContract: number;
  insurers: { insurerId: number; nameAr: string; quotes: number; avgCompliance: number }[];
}

export interface ClassPriceSuggestion {
  rfqClassId: number;
  className: string;
  rateEmployee: number;
  rateSpouse: number;
  rateChild: number;
  rateSenior: number;
}

export interface PriceSuggestion {
  source: "MODEL" | "HEURISTIC";
  classes: ClassPriceSuggestion[];
  explanationAr: string;
}

export interface Summary {
  source: "MODEL" | "CLAUDE" | "RULES";
  textAr: string;
}

// ---- Real quotations extracted by the AI module (GET /client/real-offers)
export type RealCellStatus = "MATCH" | "BETTER" | "WORSE" | "MISSING" | "UNKNOWN" | "NA";
export interface RealSource { page: number | null; text: string | null }
export interface RealCell { required: string; offered: string; status: RealCellStatus; source: RealSource | null }
export interface RealRow { label: string; byOffer: Record<string, RealCell> }
export interface RealFlag { severity: "RED" | "ORANGE"; className: string | null; messageAr: string }
export interface RealOfferClass { key: string; rawName: string | null; network: string | null; rates: Record<string, number | null>; classTotal: number | null }
export interface RealOffer {
  id: string; file: string; insurer: string; insurerShort: string; quoteRef: string | null; quoteDate: string | null; status: string | null;
  totalExclVat: number | null; totalInclVat: number | null; perMember: number | null;
  census: { stale: boolean; offerMembers: number | null; requestMembers: number; messageAr: string };
  classes: RealOfferClass[]; flags: RealFlag[]; redCount: number; orangeCount: number; compliance: number;
  cheapest: boolean; recommended: boolean; warnings: string[]; extras: { name: string; note: string | null; page: number | null }[];
}
export interface RealClassMatrix { key: string; label: string; members: number; census: Record<string, number>; rows: RealRow[] }
export interface RealRequest {
  id: string; companyName: string; sector: string | null; members: number; categories: string[];
  offers: RealOffer[]; classes: RealClassMatrix[]; headlineAr: string;
}
export interface RealOverview { sourceAr: string; requests: RealRequest[] }

// ---- Member list upload (POST /client/census/check)
export interface CensusClass { name: string; employees: number; spouses: number; children: number; seniors: number; total: number }
export interface CensusIssue { key: string; severity: "WARN" | "INFO"; titleAr: string; detailAr: string; count: number; rows: number[] }
export interface CensusResult { fileName: string; total: number; classes: CensusClass[]; issues: CensusIssue[]; skippedRows: number }

export interface AdminUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  companyId: number | null;
  companyName: string | null;
  insurerId: number | null;
  insurerName: string | null;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
}

export interface IssuedPassword {
  user: AdminUser;
  temporaryPassword: string;
}

export interface AdminCompany {
  id: number;
  name: string;
  crNumber: string | null;
  sector: string | null;
  city: string | null;
  foundedOn: string | null;
  users: number;
  requests: number;
  openRequests: number;
}

export interface AdminInsurer {
  id: number;
  nameAr: string;
  nameEn: string;
  color: string | null;
  users: number;
  quotes: number;
  won: number;
  pricingNow: number;
}

export interface AdminRfq {
  id: number;
  reference: string;
  title: string;
  companyId: number;
  companyName: string;
  status: RfqStatus;
  members: number;
  classes: number;
  quotes: number;
  pricing: number;
  policyStart: string | null;
  deadline: string | null;
  createdAt: string | null;
  awardedTo: string | null;
}

export interface AdminStats {
  clients: number;
  insurers: number;
  users: number;
  suspended: number;
  openRequests: number;
  quotes: number;
  pendingPasswordChange: number;
}
