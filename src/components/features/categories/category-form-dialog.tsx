"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { createCategoryAction, updateCategoryAction } from "@/app/(app)/categorias/actions";
import { FormError } from "@/components/auth/auth-feedback";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { ColorPicker, IconPicker } from "@/components/ui/pickers";
import { queryKeys } from "@/hooks/queries";
import { categorySchema, type CategoryInput } from "@/lib/validators/finance";
import type { Category, CategoryKind } from "@/types/db";

export interface CategoryDialogState {
  category: Category | null;
  kind: CategoryKind;
  parent: Category | null;
}

export function CategoryFormDialog({ state, onClose }: { state: CategoryDialogState | null; onClose: () => void }) {
  const title = !state ? "" : state.category ? "Editar categoría" : state.parent ? `Nueva subcategoría en ${state.parent.name}` : "Nueva categoría";
  return (
    <Dialog open={state !== null} onClose={onClose} title={title}>
      {state && <CategoryForm state={state} onDone={onClose} />}
    </Dialog>
  );
}

function CategoryForm({ state, onDone }: { state: CategoryDialogState; onDone: () => void }) {
  const { category, kind, parent } = state;
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? "",
      kind: category?.kind ?? kind,
      parentId: category?.parent_id ?? parent?.id ?? null,
      icon: category?.icon ?? parent?.icon ?? "tag",
      color: category?.color ?? parent?.color ?? "#8b5cf6",
    },
  });
  const color = useWatch({ control, name: "color" });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      try {
        const result = category ? await updateCategoryAction(category.id, values) : await createCategoryAction(values);
        if (result.error) return setFormError(result.error);
        toast.success(result.message ?? "Guardado");
        await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
        onDone();
      } catch (e) {
        console.error(e);
        setFormError("Ocurrió un error inesperado al guardar. Inténtalo de nuevo.");
      }
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <Field label="Nombre" htmlFor="cat-name" error={errors.name?.message}>
        <Input id="cat-name" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Color</span>
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Icono</span>
        <Controller control={control} name="icon" render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} />} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          {category ? "Guardar cambios" : "Crear"}
        </Button>
      </div>
    </form>
  );
}
