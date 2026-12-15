"use client";

import { Check } from "lucide-react";
import { COLOR_PALETTE, ICON_NAMES, getIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
      {COLOR_PALETTE.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={`Color ${color}`}
          onClick={() => onChange(color)}
          style={{ backgroundColor: color }}
          className="flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-transform hover:scale-110"
        >
          {value === color && <Check className="h-4 w-4 text-white" aria-hidden />}
        </button>
      ))}
    </div>
  );
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (icon: string) => void; color: string }) {
  return (
    <div role="radiogroup" aria-label="Icono" className="grid max-h-40 grid-cols-7 gap-1.5 overflow-y-auto rounded-xl border border-border p-2">
      {ICON_NAMES.map((name) => {
        const Icon = getIcon(name);
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={name}
            onClick={() => onChange(name)}
            style={active ? { backgroundColor: color, color: "#fff" } : undefined}
            className={cn("flex h-9 w-9 items-center justify-center rounded-lg", !active && "hover:bg-foreground/10")}
          >
            <Icon className="h-5 w-5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

export function IconBadge({ icon, color, className }: { icon: string; color: string; className?: string }) {
  const Icon = getIcon(icon);
  return (
    <span
      className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md", className)}
      style={{ backgroundColor: color }}
      aria-hidden
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}
