"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";

interface Props {
  id: string;
  value: string[];
  onChange: (tags: string[]) => void;
  max?: number;
}

export function TagsInput({ id, value, onChange, max = 10 }: Props) {
  const [draft, setDraft] = useState("");

  function commit() {
    const tag = draft.trim().replace(/,/g, "").slice(0, 30);
    setDraft("");
    if (!tag || value.includes(tag) || value.length >= max) return;
    onChange([...value, tag]);
  }

  return (
    <div className="space-y-2">
      <Input
        id={id}
        value={draft}
        placeholder="Escribe y pulsa Enter"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
      />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Etiquetas">
          {value.map((tag) => (
            <li key={tag} className="flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-3 pr-1 text-xs font-medium text-primary">
              {tag}
              <button
                type="button"
                onClick={() => onChange(value.filter((t) => t !== tag))}
                aria-label={`Quitar etiqueta ${tag}`}
                className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-primary/20"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
