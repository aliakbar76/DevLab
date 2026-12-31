'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { registerRequestSchema, type RegisterRequest } from '@devlab/contracts';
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
import { registerAccount } from './auth-actions';

export type RegisterFormLabels = {
  name: string;
  username: string;
  email: string;
  mobile: string;
  password: string;
  confirmPassword: string;
  submit: string;
  submitting: string;
  showPassword: string;
  hidePassword: string;
  conflict: string;
  genericError: string;
};

type RegisterFormProps = {
  labels: RegisterFormLabels;
  onSuccess: () => void;
  t?: ErrorTranslator;
};

export function RegisterForm({ labels, onSuccess, t }: RegisterFormProps) {
  const [formError, setFormError] = React.useState<'conflict' | 'generic' | unknown>(null);
  const { showModal } = useErrorPresentation();
  const cooldown = useRateLimitCooldown();
  const formRef = React.useRef<HTMLFormElement>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterRequest>({
    resolver: zodResolver(registerRequestSchema),
    defaultValues: {
      name: '',
      username: '',
      email: '',
      mobile: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = handleSubmit(
    async (values) => {
      if (cooldown.active) return;
      setFormError(null);
      try {
        await registerAccount(values);
        onSuccess();
      } catch (error) {
        if (cooldown.capture(error)) {
          return;
        }
        if (error instanceof ApiError && error.status === 409) {
          setFormError('conflict');
          return;
        }
        if (isDecisionNeededFailure(error)) {
          showModal(error, { retryable: false });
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
        <Label htmlFor="register-name">{labels.name}</Label>
        <Input
          id="register-name"
          autoComplete="name"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'register-name-error' : undefined}
          {...register('name')}
        />
        {errors.name ? (
          <p id="register-name-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.name, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-username">{labels.username}</Label>
        <Input
          id="register-username"
          autoComplete="username"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.username)}
          aria-describedby={errors.username ? 'register-username-error' : undefined}
          {...register('username')}
        />
        {errors.username ? (
          <p id="register-username-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.username, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-email">{labels.email}</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'register-email-error' : undefined}
          {...register('email')}
        />
        {errors.email ? (
          <p id="register-email-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.email, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-mobile">{labels.mobile}</Label>
        <Input
          id="register-mobile"
          type="tel"
          autoComplete="tel"
          disabled={isSubmitting}
          placeholder="+447911123456"
          aria-invalid={Boolean(errors.mobile)}
          aria-describedby={errors.mobile ? 'register-mobile-error' : undefined}
          {...register('mobile')}
        />
        {errors.mobile ? (
          <p id="register-mobile-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.mobile, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-password">{labels.password}</Label>
        <PasswordInput
          id="register-password"
          autoComplete="new-password"
          disabled={isSubmitting}
          showLabel={labels.showPassword}
          hideLabel={labels.hidePassword}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'register-password-error' : undefined}
          {...register('password')}
        />
        {errors.password ? (
          <p id="register-password-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.password, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-confirm">{labels.confirmPassword}</Label>
        <PasswordInput
          id="register-confirm"
          autoComplete="new-password"
          disabled={isSubmitting}
          showLabel={labels.showPassword}
          hideLabel={labels.hidePassword}
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={errors.confirmPassword ? 'register-confirm-error' : undefined}
          {...register('confirmPassword')}
        />
        {errors.confirmPassword ? (
          <p id="register-confirm-error" className="text-sm text-destructive">
            {t ? resolveClientFieldError(errors.confirmPassword, t) : labels.genericError}
          </p>
        ) : null}
      </div>

      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError === 'conflict'
            ? labels.conflict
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
