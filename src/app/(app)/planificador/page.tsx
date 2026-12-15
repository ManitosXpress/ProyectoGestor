import type { Metadata } from "next";
import { PlannerView } from "@/components/features/planner/planner-view";

export const metadata: Metadata = { title: "Planificador" };

export default function PlannerPage() {
  return <PlannerView />;
}
