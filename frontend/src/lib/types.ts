export type Role = "CLIENT" | "INSURER" | "BROKER" | "REGULATOR";
export type RoomType = "WARD" | "SHARED" | "PRIVATE" | "SUITE";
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
}

export interface Rfq {
  id: number;
  reference: string;
  title: string;
  status: RfqStatus;
  companyName: string;
  sector: string;
  city: string;
  policyStart: string | null;
  deadline: string | null;
  notes: string | null;
  createdAt: string;
  publishedAt: string | null;
  classes: RfqClass[];
  totalMembers: number;
  quotesCount: number;
  awardedQuoteId: number | null;
  myQuoteSubmitted: boolean | null;
}

export interface QuoteClass {
  id: number;
  rfqClassId: number;
  rfqClassName: string;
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
  networkName: string | null;
  premium: number;
  requestedMembers: number;
  coveredMembers: number;
  benefits: BenefitCell[];
  hospitals: HospitalCell[];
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
