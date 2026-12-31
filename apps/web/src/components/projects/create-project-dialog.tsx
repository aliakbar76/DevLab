'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type CreateProjectInput } from '@devlab/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
} from '@devlab/ui';
import { useCreateProject } from '@/hooks/use-api';
import { isDecisionNeededFailure, resolveErrorMessage } from '@devlab/auth';
import { validationMessage } from '@/lib/field-error';
import { useLocale } from '@/lib/locale';

export function CreateProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const createProject = useCreateProject();
  const form = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { name: '', description: '' },
  });

  function close(next: boolean) {
    if (!next) {
      form.reset();
      createProject.reset();
    }
    onOpenChange(next);
  }

  async function onSubmit(values: CreateProjectInput) {
    try {
      await createProject.mutateAsync(values);
      form.reset();
      createProject.reset();
      onOpenChange(false);
    } catch {
      // Field errors stay in the dialog. Network, timeout, and server failures open the shared modal.
    }
  }

  React.useEffect(() => {
    if (!open || !createProject.isSuccess) return;
    form.reset();
    createProject.reset();
    onOpenChange(false);
  }, [createProject, createProject.isSuccess, form, onOpenChange, open]);

  const nameError = validationMessage(form.formState.errors.name, t, 'name');

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent closeLabel={t('common.close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.createProjectTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.createProjectDescription')}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="name">{t('common.name')}</Label>
            <Input
              id="name"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'create-project-name-error' : undefined}
              {...form.register('name')}
            />
            {nameError ? (
              <p id="create-project-name-error" className="text-xs text-destructive" role="alert">
                {nameError}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t('common.description')}</Label>
            <Textarea id="description" {...form.register('description')} />
          </div>
          {createProject.isError && !isDecisionNeededFailure(createProject.error) ? (
            <p className="text-sm text-destructive" role="alert">
              {resolveErrorMessage(createProject.error, t, 'errors.createFailed')}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              loading={createProject.isPending}
              loadingLabel={t('common.creating')}
            >
              {createProject.isPending ? t('common.creating') : t('projects.createProject')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
