"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { Quote, Rfq } from "./types";

/** Where a request stands for this insurer, as in the design's tracking screen. */
export type Stage = "open" | "pricing" | "revision" | "submitted" | "won" | "partial" | "lost" | "expired" | "withdrawn";

export const STAGES: Record<Stage, { label: string; tone: "gray" | "amber" | "red" | "blue" | "green" }> = {
  open: { label: "متاح للتسعير", tone: "gray" },
  pricing: { label: "قيد التسعير", tone: "amber" },
  revision: { label: "يحتاج تحديث", tone: "red" },
  submitted: { label: "بانتظار قرار العميل", tone: "blue" },
  won: { label: "تم اختيار عرضكم", tone: "green" },
  partial: { label: "تم اختيار عرضكم جزئيًا", tone: "green" },
  lost: { label: "لم يتم اختيار عرضكم", tone: "gray" },
  expired: { label: "انتهت المهلة", tone: "gray" },
  withdrawn: { label: "مسحوب", tone: "gray" },
};

export const chip: Record<(typeof STAGES)[Stage]["tone"], string> = {
  gray: "bg-gray-bg text-gray",
  amber: "bg-ask-bg text-ask",
  red: "bg-down-bg text-down",
  blue: "bg-up-bg text-up",
  green: "bg-ok-bg text-ok",
};

/** Whole days from today until an ISO date (negative once past). */
export function daysUntil(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso + (iso.length === 10 ? "T23:59:59" : "")).getTime() - now) / 86400000);
}

export function dayText(d: number | null): string {
  if (d == null) return "—";
  if (d <= 0) return "أقل من يوم";
  if (d === 1) return "يوم واحد";
  if (d === 2) return "يومين";
  if (d <= 10) return `${d} أيام`;
  return `${d} يومًا`;
}

/** "متبقٍ 9 أيام · ينتهي في 2026/12/14", or that the date has passed. */
export function timeLeft(iso: string | null | undefined, now: number, ends = "ينتهي"): string {
  if (!iso) return "—";
  const d = daysUntil(iso, now);
  const end = iso.slice(0, 10).replace(/-/g, "/");
  if (d != null && d < 0) return `انتهى في ${end}`;
  return `متبقٍ ${dayText(d)} · ${ends} في ${end}`;
}

/** Short form for tiles that already show the date: "متبقٍ 9 أيام". */
export function leftShort(iso: string | null | undefined, now: number): string {
  const d = daysUntil(iso, now);
  return d == null ? "—" : d < 0 ? "انتهى الموعد" : `متبقٍ ${dayText(d)}`;
}

export function sizeOf(members: number): string {
  return members < 100 ? "صغيرة (أقل من 100)" : members < 250 ? "متوسطة (100–249)" : "كبيرة (250+)";
}

export function quoteStage(q: Quote): Stage {
  if (q.status === "WITHDRAWN") return "withdrawn";
  if (q.status === "ACCEPTED" || (q.pickedClasses > 0 && q.pickedClasses === q.totalClasses)) return "won";
  if (q.pickedClasses > 0) return "partial";
  if (q.status === "REJECTED" || q.rfqStatus === "AWARDED" || q.rfqStatus === "CLOSED") return "lost";
  if (q.stale || q.negotiationRequested) return "revision";
  return "submitted";
}

export function pricingStage(r: Rfq, now: number): Stage {
  const left = daysUntil(r.pricingDueOn, now);
  return left != null && left < 0 ? "expired" : "pricing";
}

/** Sidebar badges: requests open for pricing, and requests this insurer is pricing now. */
export function useInsurerCounts(ready: boolean) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!ready) return;
    Promise.all([api<Rfq[]>("/insurer/rfqs"), api<Rfq[]>("/insurer/pricing")])
      .then(([open, pricing]) => setCounts({ "/insurer": open.filter((r) => !r.pricingStarted).length, "/insurer/quotes": pricing.length }))
      .catch(() => {});
  }, [ready]);
  return counts;
}

/** Current time, read after mount: calling Date.now() while rendering breaks Next's prerender. 0 until mounted. */
export function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
  }, []);
  return now;
}
