'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createTaskSchema, type CreateTaskInput, type TaskStatus } from '@devlab/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TASK_STATUSES,
  Textarea,
} from '@devlab/ui';
import { useCreateTask, useProjectMembers } from '@/hooks/use-api';
import { isDecisionNeededFailure, resolveErrorMessage } from '@devlab/auth';
import { validationMessage } from '@/lib/field-error';
import { useLocale } from '@/lib/locale';
import { STATUS_OPTION_PATH } from '@/lib/status';

function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function CreateTaskDialog({
  projectId,
  open,
  onOpenChange,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const createTask = useCreateTask(projectId);
  const membersQuery = useProjectMembers(projectId);
  const form = useForm<CreateTaskInput>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'TODO',
      assigneeId: null,
    },
  });

  function close(next: boolean) {
    if (!next) {
      form.reset({ title: '', description: '', status: 'TODO', assigneeId: null });
      createTask.reset();
    }
    onOpenChange(next);
  }

  async function onSubmit(values: CreateTaskInput) {
    try {
      await createTask.mutateAsync(values);
      form.reset({ title: '', description: '', status: 'TODO', assigneeId: null });
      createTask.reset();
      onOpenChange(false);
    } catch {
      // Field errors stay in the dialog. Network, timeout, and server failures open the shared modal.
    }
  }

  React.useEffect(() => {
    if (!open || !createTask.isSuccess) return;
    form.reset({ title: '', description: '', status: 'TODO', assigneeId: null });
    createTask.reset();
    onOpenChange(false);
  }, [createTask, createTask.isSuccess, form, onOpenChange, open]);

  const titleError = validationMessage(form.formState.errors.title, t, 'title');

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent closeLabel={t('common.close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.createTaskTitle')}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="title">{t('common.title')}</Label>
            <Input id="title" aria-invalid={titleError ? true : undefined} {...form.register('title')} />
            {titleError ? (
              <p className="text-xs text-destructive" role="alert">
                {titleError}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t('common.description')}</Label>
            <Textarea id="description" {...form.register('description')} />
          </div>
          <div className="space-y-2">
            <Label>{t('common.status')}</Label>
            <Select
              value={form.watch('status') ?? 'TODO'}
              onValueChange={(value) => {
                if (isTaskStatus(value)) form.setValue('status', value);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TASK_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {t(STATUS_OPTION_PATH[status])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t('common.assignee')}</Label>
            <Select
              value={form.watch('assigneeId') ?? 'unassigned'}
              onValueChange={(value) => form.setValue('assigneeId', value === 'unassigned' ? null : value)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('common.unassigned')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">{t('common.unassigned')}</SelectItem>
                {membersQuery.isError ? (
                  <SelectItem value="members-error" disabled>
                    {t('errors.membersLoadFailed')}
                  </SelectItem>
                ) : null}
                {(membersQuery.data ?? []).map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {createTask.isError && !isDecisionNeededFailure(createTask.error) ? (
            <p className="text-sm text-destructive" role="alert">
              {resolveErrorMessage(createTask.error, t, 'errors.createFailed')}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" loading={createTask.isPending} loadingLabel={t('common.creating')}>
              {createTask.isPending ? t('common.creating') : t('tasks.createTask')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
