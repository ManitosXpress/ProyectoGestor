"use client";

import { ErrorPanel } from "@/components/layout/error-panel";

/** Error dentro del área autenticada: se conserva el menú lateral/inferior. */
export default function AppError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} />;
}
