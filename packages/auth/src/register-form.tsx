'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { registerRequestSchema, type RegisterRequest } from '@devlab/contracts';
import { Button, Input, Label } from '@devlab/ui';
import { ApiError } from './api-client';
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
};

export function RegisterForm({ labels, onSuccess }: RegisterFormProps) {
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const cooldown = useRateLimitCooldown();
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

  const onSubmit = handleSubmit(async (values) => {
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
        setFormError(labels.conflict);
        return;
      }
      setFormError(labels.genericError);
    }
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="register-name">{labels.name}</Label>
        <Input id="register-name" autoComplete="name" disabled={isSubmitting} {...register('name')} />
        {errors.name ? <p className="text-sm text-destructive">{errors.name.message}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-username">{labels.username}</Label>
        <Input
          id="register-username"
          autoComplete="username"
          disabled={isSubmitting}
          {...register('username')}
        />
        {errors.username ? (
          <p className="text-sm text-destructive">{errors.username.message}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-email">{labels.email}</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          disabled={isSubmitting}
          {...register('email')}
        />
        {errors.email ? <p className="text-sm text-destructive">{errors.email.message}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-mobile">{labels.mobile}</Label>
        <Input
          id="register-mobile"
          type="tel"
          autoComplete="tel"
          disabled={isSubmitting}
          placeholder="+447911123456"
          {...register('mobile')}
        />
        {errors.mobile ? <p className="text-sm text-destructive">{errors.mobile.message}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-password">{labels.password}</Label>
        <div className="relative">
          <Input
            id="register-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            disabled={isSubmitting}
            className="pe-10"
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

      <div className="flex flex-col gap-2">
        <Label htmlFor="register-confirm">{labels.confirmPassword}</Label>
        <Input
          id="register-confirm"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          disabled={isSubmitting}
          {...register('confirmPassword')}
        />
        {errors.confirmPassword ? (
          <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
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
