"use client";

import { RequestForm } from "@/components/RequestForm";
import { Shell } from "@/components/Shell";
import { useRequireRole } from "@/lib/auth";

export default function NewRfq() {
  const { ready } = useRequireRole(["CLIENT"]);
  return ready ? <RequestForm /> : <Shell ready={false}>{null}</Shell>;
}
