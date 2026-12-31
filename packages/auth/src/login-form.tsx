'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { loginRequestSchema, type LoginRequest } from '@devlab/contracts';
import { Button, Input, Label, PasswordInput, focusFirstInvalidField } from '@devlab/ui';
import { ApiError } from './api-client';
import {
  isDecisionNeededFailure,
  resolveClientFieldError,
  resolveErrorMessage,
  type ErrorTranslator,
} from './error-messages';
import { useErrorPresentation } from './error-presentation';
import { RateLimitNotice, useRateLimitCooldown } from './rate-limit-ui';
import { loginWithPassword } from './auth-actions';

export type LoginFormLabels = {
  identifier: string;
  password: string;
  submit: string;
  submitting: string;
  showPassword: string;
  hidePassword: string;
  invalidCredentials: string;
  genericError: string;
};

type LoginFormProps = {
  labels: LoginFormLabels;
  onSuccess: () => void;
  t?: ErrorTranslator;
};

export function LoginForm({ labels, onSuccess, t }: LoginFormProps) {
  const [formError, setFormError] = React.useState<'credentials' | 'generic' | unknown>(null);
  const { showModal } = useErrorPresentation();
  const cooldown = useRateLimitCooldown();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const formRef = React.useRef<HTMLFormElement>(null);
  const onSubmit = handleSubmit(
    async (values) => {
    if (cooldown.active) return;
    setFormError(null);
    try {
      await loginWithPassword(values);
      onSuccess();
    } catch (error) {
      if (cooldown.capture(error)) {
        return;
      }
      if (error instanceof ApiError && error.status === 401) {
        setFormError('credentials');
        return;
      }
      if (isDecisionNeededFailure(error)) {
        showModal(error, {
          retryable: true,
          retry: async () => {
            await loginWithPassword(values);
            onSuccess();
          },
        });
        return;
      }
      setFormError(t ? error : 'generic');
    }
    },
    () => {
      window.requestAnimationFrame(() => focusFirstInvalidField(formRef.current));
    },
  );

  return (
    <form ref={formRef} className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="auth-identifier">{labels.identifier}</Label>
        <Input
          id="auth-identifier"
          autoComplete="username"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.identifier)}
          aria-describedby={errors.identifier ? 'auth-identifier-error' : undefined}
          {...register('identifier')}
        />
        {errors.identifier ? (
          <p id="auth-identifier-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.identifier, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="auth-password">{labels.password}</Label>
        <PasswordInput
          id="auth-password"
          autoComplete="current-password"
          disabled={isSubmitting}
          showLabel={labels.showPassword}
          hideLabel={labels.hidePassword}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'auth-password-error' : undefined}
          {...register('password')}
        />
        {errors.password ? (
          <p id="auth-password-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.password, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError === 'credentials'
            ? labels.invalidCredentials
            : formError === 'generic' || !t
              ? labels.genericError
              : resolveErrorMessage(formError, t)}
        </p>
      ) : null}
      {cooldown.until !== null ? <RateLimitNotice until={cooldown.until} /> : null}

      <Button type="submit" disabled={isSubmitting || cooldown.active}>
        {isSubmitting ? labels.submitting : labels.submit}
      </Button>
    </form>
  );
}
