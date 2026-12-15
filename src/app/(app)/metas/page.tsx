import type { Metadata } from "next";
import { GoalsView } from "@/components/features/goals/goals-view";

export const metadata: Metadata = { title: "Metas de ahorro" };

export default function GoalsPage() {
  return <GoalsView />;
}
