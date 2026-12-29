'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { loginRequestSchema, type LoginRequest } from '@devlab/contracts';
import { Button, Input, Label } from '@devlab/ui';
import { ApiError } from './api-client';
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
};

export function LoginForm({ labels, onSuccess }: LoginFormProps) {
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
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

  const onSubmit = handleSubmit(async (values) => {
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
        setFormError(labels.invalidCredentials);
        return;
      }
      setFormError(labels.genericError);
    }
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="auth-identifier">{labels.identifier}</Label>
        <Input
          id="auth-identifier"
          autoComplete="username"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.identifier)}
          {...register('identifier')}
        />
        {errors.identifier ? (
          <p className="text-sm text-destructive">{errors.identifier.message}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="auth-password">{labels.password}</Label>
        <div className="relative">
          <Input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            disabled={isSubmitting}
            className="pe-10"
            aria-invalid={Boolean(errors.password)}
            {...register('password')}
          />
          <button
            type="button"
            className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground"
            aria-label={showPassword ? labels.hidePassword : labels.showPassword}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errors.password ? (
          <p className="text-sm text-destructive">{errors.password.message}</p>
        ) : null}
      </div>

      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
      {cooldown.until !== null ? <RateLimitNotice until={cooldown.until} /> : null}

      <Button type="submit" disabled={isSubmitting || cooldown.active}>
        {isSubmitting ? labels.submitting : labels.submit}
      </Button>
    </form>
  );
}
