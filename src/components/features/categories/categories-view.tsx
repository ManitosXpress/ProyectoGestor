"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, FolderTree, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteCategoryAction,
  restoreDefaultCategoriesAction,
  setCategoryArchivedAction,
} from "@/app/(app)/categorias/actions";
import { CategoryFormDialog, type CategoryDialogState } from "@/components/features/categories/category-form-dialog";
import { Reveal } from "@/components/glass/reveal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconBadge } from "@/components/ui/pickers";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys, useCategories } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import type { Category, CategoryKind } from "@/types/db";

export function CategoriesView() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useCategories();
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [dialog, setDialog] = useState<CategoryDialogState | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [pending, startTransition] = useTransition();

  const all = (data ?? []).filter((c) => c.kind === kind && (showArchived || !c.is_archived));
  const parents = all.filter((c) => c.parent_id === null);
  const childrenOf = (id: string) => all.filter((c) => c.parent_id === id);
  const archivedCount = (data ?? []).filter((c) => c.is_archived).length;

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.categories });

  const run = (fn: () => Promise<{ error?: string; message?: string }>) =>
    startTransition(async () => {
      const result = await fn();
      if (result.error) toast.error(result.error);
      else {
        toast.success(result.message ?? "Listo");
        await refresh();
      }
      setToDelete(null);
    });

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Categorías</h1>
          <p className="text-muted-foreground">Organiza tus ingresos y egresos con categorías y subcategorías.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => run(restoreDefaultCategoriesAction)} disabled={pending}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Restaurar predeterminadas
          </Button>
          <Button onClick={() => setDialog({ category: null, kind, parent: null })}>
            <Plus className="h-4 w-4" aria-hidden /> Nueva categoría
          </Button>
        </div>
      </Reveal>

      <Segmented<CategoryKind>
        label="Tipo de categoría"
        value={kind}
        onChange={setKind}
        options={[
          { value: "expense", label: "Egresos" },
          { value: "income", label: "Ingresos" },
        ]}
        className="max-w-xs"
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 rounded-3xl" />
          ))}
        </div>
      ) : parents.length === 0 ? (
        <section className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <FolderTree className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">No hay categorías de este tipo</h2>
          <p className="max-w-sm text-muted-foreground">Crea una nueva o restaura las predeterminadas.</p>
        </section>
      ) : (
        <ul className="grid items-start gap-4 md:grid-cols-2">
          {parents.map((p) => (
            <li key={p.id} className={cn("glass p-4", p.is_archived && "opacity-60")}>
              <div className="flex items-center gap-3">
                <IconBadge icon={p.icon} color={p.color} />
                <h2 className="min-w-0 flex-1 truncate font-semibold">
                  {p.name}
                  {p.is_archived && <span className="ml-2 text-xs font-normal text-muted-foreground">Archivada</span>}
                </h2>
                <RowActions
                  category={p}
                  onEdit={() => setDialog({ category: p, kind, parent: null })}
                  onArchive={() => run(() => setCategoryArchivedAction(p.id, !p.is_archived))}
                  onDelete={() => setToDelete(p)}
                  disabled={pending}
                />
              </div>
              <ul className="mt-3 space-y-1 border-l-2 border-border pl-4">
                {childrenOf(p.id).map((s) => (
                  <li key={s.id} className={cn("flex items-center gap-2 py-1", s.is_archived && "opacity-60")}>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                    <RowActions
                      category={s}
                      compact
                      onEdit={() => setDialog({ category: s, kind, parent: p })}
                      onArchive={() => run(() => setCategoryArchivedAction(s.id, !s.is_archived))}
                      onDelete={() => setToDelete(s)}
                      disabled={pending}
                    />
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => setDialog({ category: null, kind, parent: p })}
                    className="flex items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-primary hover:underline"
                  >
                    <Plus className="h-4 w-4" aria-hidden /> Subcategoría
                  </button>
                </li>
              </ul>
            </li>
          ))}
        </ul>
      )}

      {archivedCount > 0 && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[hsl(var(--primary))]"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Mostrar archivadas ({archivedCount})
        </label>
      )}

      <CategoryFormDialog state={dialog} onClose={() => setDialog(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && run(() => deleteCategoryAction(toDelete.id))}
        loading={pending}
        title="¿Eliminar categoría?"
        description={`Se eliminará "${toDelete?.name ?? ""}"${
          toDelete?.parent_id === null ? " y todas sus subcategorías" : ""
        }. Las transacciones asociadas quedarán sin categoría. Si prefieres conservarlas, archívala.`}
      />
    </div>
  );
}

function RowActions({
  category,
  compact,
  onEdit,
  onArchive,
  onDelete,
  disabled,
}: {
  category: Category;
  compact?: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  disabled: boolean;
}) {
  const size = compact ? "h-8 w-8" : "h-9 w-9";
  const btn = cn("flex items-center justify-center rounded-lg hover:bg-foreground/10 disabled:opacity-50", size);
  return (
    <div className="flex shrink-0">
      <button type="button" className={btn} onClick={onEdit} aria-label={`Editar ${category.name}`}>
        <Pencil className="h-4 w-4" aria-hidden />
      </button>
      <button type="button" className={btn} onClick={onArchive} disabled={disabled} aria-label={`${category.is_archived ? "Restaurar" : "Archivar"} ${category.name}`}>
        {category.is_archived ? <ArchiveRestore className="h-4 w-4" aria-hidden /> : <Archive className="h-4 w-4" aria-hidden />}
      </button>
      <button type="button" className={cn(btn, "text-destructive")} onClick={onDelete} aria-label={`Eliminar ${category.name}`}>
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
