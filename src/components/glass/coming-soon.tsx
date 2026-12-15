import type { LucideIcon } from "lucide-react";
import { Reveal } from "@/components/glass/reveal";

interface ComingSoonProps {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
}

/** Estado vacío amigable para secciones aún no construidas. */
export function ComingSoon({ title, description, phase, icon: Icon }: ComingSoonProps) {
  return (
    <Reveal>
      <h1 className="mb-6 text-3xl font-bold tracking-tight">{title}</h1>
      <section className="glass flex flex-col items-center gap-3 px-6 py-16 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Icon className="h-8 w-8" aria-hidden />
        </span>
        <h2 className="text-xl font-semibold">Próximamente</h2>
        <p className="max-w-md text-muted-foreground">{description}</p>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{phase}</span>
      </section>
    </Reveal>
  );
}
