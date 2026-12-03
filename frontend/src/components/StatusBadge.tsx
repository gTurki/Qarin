import type { RfqStatus } from "@/lib/types";
import { statusLabels } from "@/lib/format";
import { Badge } from "./ui";

export function StatusBadge({ status }: { status: RfqStatus }) {
  const tone = status === "OPEN" ? "green" : status === "AWARDED" ? "blue" : status === "DRAFT" ? "amber" : "slate";
  return <Badge tone={tone}>{statusLabels[status]}</Badge>;
}
