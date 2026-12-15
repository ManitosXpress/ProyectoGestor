import type { Metadata } from "next";
import { RecurringView } from "@/components/features/recurring/recurring-view";

export const metadata: Metadata = { title: "Pagos recurrentes" };

export default function RecurringPage() {
  return <RecurringView />;
}
