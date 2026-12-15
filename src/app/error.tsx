"use client";

import { ErrorPanel } from "@/components/layout/error-panel";

export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <ErrorPanel {...props} />
    </main>
  );
}
