'use client';

import * as React from 'react';
import { useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import {
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPES_FORBIDDING_COMPANY,
  PROFILE_BIOGRAPHY_MAX,
  PROFILE_IMAGE_EXTENSIONS,
  PROFILE_IMAGE_MAX_BYTES,
  PROFILE_MESSAGES,
  PROFILE_RESUME_MAX_BYTES,
  PROFILE_SKILLS_MAX_COUNT,
  createCompleteProfileSchema,
  type CurrentProfileResponse,
  type EmploymentType,
} from '@devlab/contracts';
import {
  ApiError,
  isDecisionNeededFailure,
  loadErrorTitle,
  resolveErrorMessage,
  translateFormFieldError,
  type ErrorTranslator,
} from '@devlab/auth';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@devlab/ui';
import { formatDate } from '@devlab/i18n';
import {
  checkProfileAvailability,
  fetchProfileFile,
  useCurrentProfile,
  useSaveProfile,
} from '@/hooks/use-profile';
import { useLocale } from '@/lib/locale';

type ProfileFormValues = {
  fullName: string;
  mobile: string;
  nationalId: string;
  birthDate: string;
  workExperience: string;
  address: string;
  website: string;
  employmentType: EmploymentType | '';
  companyName: string;
  skills: string[];
  biography: string;
  termsAcceptance: boolean;
};

const EMPTY_FORM: ProfileFormValues = {
  fullName: '',
  mobile: '',
  nationalId: '',
  birthDate: '',
  workExperience: '',
  address: '',
  website: '',
  employmentType: '',
  companyName: '',
  skills: [''],
  biography: '',
  termsAcceptance: false,
};

function valuesFromProfile(data: CurrentProfileResponse): ProfileFormValues {
  if (!data.profile) {
    return { ...EMPTY_FORM, fullName: data.account.name };
  }
  return {
    fullName: data.profile.fullName,
    mobile: data.profile.mobile,
    nationalId: data.profile.nationalId,
    birthDate: data.profile.birthDate,
    workExperience: String(data.profile.workExperience),
    address: data.profile.address ?? '',
    website: data.profile.website ?? '',
    employmentType: data.profile.employmentType,
    companyName: data.profile.companyName ?? '',
    skills: data.profile.skills.length > 0 ? data.profile.skills : [''],
    biography: data.profile.biography ?? '',
    termsAcceptance: false,
  };
}

function assignFormError(
  errors: FieldErrors<ProfileFormValues>,
  path: (string | number)[],
  message: string,
) {
  const issue = { type: 'validate', message };
  if (path[0] === 'skills' && typeof path[1] === 'number') {
    const skills: Array<{ type: string; message: string } | undefined> = Array.isArray(
      errors.skills,
    )
      ? [...(errors.skills as Array<{ type: string; message: string } | undefined>)]
      : [];
    if (!skills[path[1]]) {
      skills[path[1]] = issue;
    }
    errors.skills = skills as FieldErrors<ProfileFormValues>['skills'];
    return;
  }
  const key = path.length === 0 ? 'fullName' : String(path[0]);
  const record = errors as Record<string, { type: string; message: string } | undefined>;
  if (!record[key]) {
    record[key] = issue;
  }
}

function FieldMessage({
  id,
  error,
  t,
}: {
  id: string;
  error?: { type?: string; message?: string };
  t: ErrorTranslator;
}) {
  const message = translateFormFieldError(error, t);
  if (!message) return null;
  return (
    <p id={id} className="text-xs text-destructive" role="alert">
      {message}
    </p>
  );
}

export function ProfileView() {
  const { locale, t } = useLocale();
  const profileQuery = useCurrentProfile();
  const saveProfile = useSaveProfile();
  const schema = React.useMemo(() => createCompleteProfileSchema(), []);
  const resolver: Resolver<ProfileFormValues> = async (values) => {
    const payload = {
      ...values,
      termsAcceptance: profileQuery.data?.termsAcceptanceRequired ? values.termsAcceptance : true,
    };
    const parsed = schema.safeParse(payload);
    if (parsed.success) {
      return { values, errors: {} };
    }
    const errors: FieldErrors<ProfileFormValues> = {};
    for (const issue of parsed.error.issues) {
      assignFormError(errors, issue.path, issue.message);
    }
    return { values: {}, errors };
  };

  const form = useForm<ProfileFormValues>({
    defaultValues: EMPTY_FORM,
    mode: 'onBlur',
    resolver,
  });

  const [formError, setFormError] = React.useState<unknown>(null);
  const [saveSucceeded, setSaveSucceeded] = React.useState(false);
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [resumeFile, setResumeFile] = React.useState<File | null>(null);
  const [removeImage, setRemoveImage] = React.useState(false);
  const [removeResume, setRemoveResume] = React.useState(false);
  const [imagePreview, setImagePreview] = React.useState<string | null>(null);
  const [availability, setAvailability] = React.useState<Record<string, boolean>>({});
  const firstErrorRef = React.useRef<string | null>(null);

  const employmentType = form.watch('employmentType');
  const skills = form.watch('skills');
  const biography = form.watch('biography');
  const nationalIdValue = form.watch('nationalId');
  const mobileValue = form.watch('mobile');
  const companyRequired =
    employmentType === 'employed' || employmentType === 'selfEmployed';
  const companyForbidden =
    employmentType !== '' && EMPLOYMENT_TYPES_FORBIDDING_COMPANY.has(employmentType);

  React.useEffect(() => {
    if (profileQuery.data) {
      form.reset(valuesFromProfile(profileQuery.data));
    }
  }, [form, profileQuery.data]);

  React.useEffect(() => {
    if (companyForbidden) {
      form.setValue('companyName', '');
    }
  }, [companyForbidden, form]);

  React.useEffect(() => {
    let revoked: string | null = null;
    if (imageFile) {
      const url = URL.createObjectURL(imageFile);
      setImagePreview(url);
      revoked = url;
    } else if (profileQuery.data?.profile?.profileImage && !removeImage) {
      void fetchProfileFile('image')
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          setImagePreview(url);
          revoked = url;
        })
        .catch(() => setImagePreview(null));
    } else {
      setImagePreview(null);
    }
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [imageFile, profileQuery.data?.profile?.profileImage, removeImage]);

  React.useEffect(() => {
    const nationalId = nationalIdValue;
    const mobile = mobileValue;
    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      void (async () => {
        const next: Record<string, boolean> = {};
        if (nationalId.trim().length > 0 && !form.getFieldState('nationalId').invalid) {
          try {
            const result = await checkProfileAvailability('nationalId', nationalId, controller.signal);
            next.nationalId = result.available;
          } catch {
            // Advisory only.
          }
        }
        if (mobile.trim().length > 0 && !form.getFieldState('mobile').invalid) {
          try {
            const result = await checkProfileAvailability('mobile', mobile, controller.signal);
            next.mobile = result.available;
          } catch {
            // Advisory only.
          }
        }
        if (!controller.signal.aborted) {
          setAvailability(next);
        }
      })();
    }, 400);
    return () => {
      controller.abort();
      window.clearTimeout(handle);
    };
  }, [form, nationalIdValue, mobileValue]);

  function applyServerErrors(error: unknown) {
    if (isDecisionNeededFailure(error)) {
      setFormError(null);
      return;
    }
    if (!(error instanceof ApiError)) {
      setFormError(error);
      return;
    }
    if (error.fieldErrors.length > 0) {
      for (const fieldError of error.fieldErrors) {
        const path = fieldError.path.replace(/\.(\d+)/g, '.$1') as keyof ProfileFormValues;
        form.setError(path, { type: fieldError.code, message: fieldError.code });
      }
      firstErrorRef.current = error.fieldErrors[0]?.path ?? null;
      setFormError(null);
      return;
    }
    setFormError(error);
  }

  async function onSubmit(values: ProfileFormValues) {
    setFormError(null);
    setSaveSucceeded(false);
    if (imageFile) {
      const extOk = PROFILE_IMAGE_EXTENSIONS.some((ext) =>
        imageFile.name.toLowerCase().endsWith(ext),
      );
      if (!extOk || imageFile.size > PROFILE_IMAGE_MAX_BYTES) {
        form.setError('fullName', { type: 'custom', message: PROFILE_MESSAGES.imageInvalid });
        setFormError(new Error(PROFILE_MESSAGES.imageInvalid));
        return;
      }
    }
    if (resumeFile && (resumeFile.size > PROFILE_RESUME_MAX_BYTES || !resumeFile.name.toLowerCase().endsWith('.pdf'))) {
      setFormError(new Error(PROFILE_MESSAGES.resumeInvalid));
      return;
    }

    const body = new FormData();
    body.set('fullName', values.fullName);
    body.set('mobile', values.mobile);
    body.set('nationalId', values.nationalId);
    body.set('birthDate', values.birthDate);
    body.set('workExperience', values.workExperience);
    body.set('address', values.address);
    body.set('website', values.website);
    body.set('employmentType', values.employmentType);
    body.set('companyName', companyForbidden ? '' : values.companyName);
    body.set('skills', JSON.stringify(values.skills.filter((skill) => skill.trim().length > 0)));
    body.set('biography', values.biography);
    if (profileQuery.data?.termsAcceptanceRequired) {
      body.set('termsAcceptance', values.termsAcceptance ? 'true' : 'false');
    }
    if (imageFile) {
      body.set('profileImage', imageFile);
      body.set('profileImageAction', 'replace');
    } else if (removeImage) {
      body.set('profileImageAction', 'remove');
    }
    if (resumeFile) {
      body.set('resume', resumeFile);
      body.set('resumeAction', 'replace');
    } else if (removeResume) {
      body.set('resumeAction', 'remove');
    }

    try {
      await saveProfile.mutateAsync({ body, exists: Boolean(data.profile) });
      setImageFile(null);
      setResumeFile(null);
      setRemoveImage(false);
      setRemoveResume(false);
      setSaveSucceeded(true);
    } catch (error) {
      if (isDecisionNeededFailure(error)) {
        return;
      }
      applyServerErrors(error);
      const first = firstErrorRef.current;
      if (first) {
        const element = document.getElementById(first.split('.')[0] ?? first);
        element?.focus();
      }
    }
  }

  if (profileQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;
  }

  if (profileQuery.isError && !profileQuery.data) {
    return (
      <ErrorState
        title={
          profileQuery.error ? loadErrorTitle(profileQuery.error, t) : t('profile.loadError')
        }
        description={resolveErrorMessage(profileQuery.error, t)}
        action={
          <Button type="button" onClick={() => void profileQuery.refetch()}>
            {t('common.retry')}
          </Button>
        }
      />
    );
  }

  if (!profileQuery.data) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;
  }

  const data = profileQuery.data;
  const errors = form.formState.errors;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {profileQuery.isError ? (
        <p className="text-sm text-muted-foreground" role="status">
          {t('errors.backgroundRefresh')}
        </p>
      ) : null}
      <PageHeader title={t('profile.title')} description={t('profile.description')} />

      {!data.profile ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.emptyTitle')}</CardTitle>
            <CardDescription>{t('profile.emptyDescription')}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <form
        className="space-y-6"
        noValidate
        onSubmit={form.handleSubmit(onSubmit, (invalid) => {
          const first = Object.keys(invalid)[0];
          if (first) {
            document.getElementById(first)?.focus();
          }
        })}
      >
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.title')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t('common.email')}</Label>
              <Input id="email" value={data.account.email} readOnly disabled />
              <p className="text-xs text-muted-foreground">{t('profile.emailReadOnly')}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="accountMobile">{t('profile.accountMobile')}</Label>
              <Input id="accountMobile" value={data.account.accountMobile ?? ''} readOnly disabled />
              <p className="text-xs text-muted-foreground">{t('profile.accountMobileHint')}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fullName">
                {t('profile.fullName')} ({t('profile.required')})
              </Label>
              <Input
                id="fullName"
                autoComplete="name"
                aria-invalid={errors.fullName ? true : undefined}
                aria-describedby={errors.fullName ? 'fullName-error' : undefined}
                {...form.register('fullName')}
              />
              <FieldMessage id="fullName-error" error={errors.fullName} t={t} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="mobile">
                {t('profile.profileMobile')} ({t('profile.required')})
              </Label>
              <Input
                id="mobile"
                inputMode="tel"
                autoComplete="tel"
                aria-invalid={errors.mobile ? true : undefined}
                aria-describedby="mobile-hint mobile-error"
                {...form.register('mobile')}
              />
              <p id="mobile-hint" className="text-xs text-muted-foreground">
                {t('profile.profileMobileHint')} {t('profile.availabilityHint')}
              </p>
              <FieldMessage id="mobile-error" error={errors.mobile} t={t} />
              {availability.mobile !== undefined ? (
                <p className="text-xs text-muted-foreground">
                  {availability.mobile ? t('profile.availabilityFree') : t('profile.availabilityTaken')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="nationalId">
                {t('profile.nationalId')} ({t('profile.required')})
              </Label>
              <Input
                id="nationalId"
                inputMode="numeric"
                aria-invalid={errors.nationalId ? true : undefined}
                aria-describedby="nationalId-hint nationalId-error"
                {...form.register('nationalId')}
              />
              <p id="nationalId-hint" className="text-xs text-muted-foreground">
                {t('profile.nationalIdHint')}
              </p>
              <FieldMessage id="nationalId-error" error={errors.nationalId} t={t} />
              {availability.nationalId !== undefined ? (
                <p className="text-xs text-muted-foreground">
                  {availability.nationalId ? t('profile.availabilityFree') : t('profile.availabilityTaken')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="birthDate">
                {t('profile.birthDate')} ({t('profile.required')})
              </Label>
              <Input
                id="birthDate"
                inputMode="numeric"
                placeholder="YYYY-MM-DD"
                aria-invalid={errors.birthDate ? true : undefined}
                aria-describedby="birthDate-hint birthDate-error"
                {...form.register('birthDate')}
              />
              <p id="birthDate-hint" className="text-xs text-muted-foreground">
                {t('profile.birthDateHint')}
                {data.profile ? ` ${formatDate(`${data.profile.birthDate}T00:00:00.000Z`, locale)}` : ''}
              </p>
              <FieldMessage id="birthDate-error" error={errors.birthDate} t={t} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="workExperience">
                {t('profile.workExperience')} ({t('profile.required')})
              </Label>
              <Input
                id="workExperience"
                inputMode="numeric"
                aria-invalid={errors.workExperience ? true : undefined}
                aria-describedby={errors.workExperience ? 'workExperience-error' : undefined}
                {...form.register('workExperience')}
              />
              <FieldMessage id="workExperience-error" error={errors.workExperience} t={t} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="employmentType">
                {t('profile.employmentType')} ({t('profile.required')})
              </Label>
              <Select
                value={employmentType || undefined}
                onValueChange={(value) =>
                  form.setValue('employmentType', value as EmploymentType, { shouldValidate: true })
                }
              >
                <SelectTrigger id="employmentType" aria-invalid={errors.employmentType ? true : undefined}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EMPLOYMENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {t(`profile.${type}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldMessage id="employmentType-error" error={errors.employmentType} t={t} />
            </div>

            {!companyForbidden ? (
              <div className="space-y-2">
                <Label htmlFor="companyName">
                  {t('profile.companyName')} (
                  {companyRequired ? t('profile.required') : t('profile.optional')})
                </Label>
                <Input
                  id="companyName"
                  aria-invalid={errors.companyName ? true : undefined}
                  aria-describedby={errors.companyName ? 'companyName-error' : undefined}
                  {...form.register('companyName')}
                />
                <FieldMessage id="companyName-error" error={errors.companyName} t={t} />
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="address">
                {t('profile.address')} ({t('profile.optional')})
              </Label>
              <Textarea id="address" {...form.register('address')} />
              <FieldMessage id="address-error" error={errors.address} t={t} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">
                {t('profile.website')} ({t('profile.optional')})
              </Label>
              <Input id="website" inputMode="url" {...form.register('website')} />
              <FieldMessage id="website-error" error={errors.website} t={t} />
            </div>

            <div className="space-y-2">
              <Label>
                {t('profile.skills')} ({t('profile.required')})
              </Label>
              {skills.map((_, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    id={index === 0 ? 'skills' : `skills-${index}`}
                    aria-invalid={errors.skills?.[index] ? true : undefined}
                    aria-describedby={errors.skills?.[index] ? `skills-${index}-error` : undefined}
                    {...form.register(`skills.${index}` as const)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      form.setValue(
                        'skills',
                        skills.filter((__, skillIndex) => skillIndex !== index),
                      )
                    }
                  >
                    {t('profile.removeSkill')}
                  </Button>
                  <FieldMessage
                    id={`skills-${index}-error`}
                    error={errors.skills?.[index]}
                    t={t}
                  />
                </div>
              ))}
              <FieldMessage id="skills-error" error={errors.skills} t={t} />
              {skills.length < PROFILE_SKILLS_MAX_COUNT ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => form.setValue('skills', [...skills, ''])}
                >
                  {t('profile.addSkill')}
                </Button>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="biography">
                {t('profile.biography')} ({t('profile.optional')})
              </Label>
              <Textarea id="biography" {...form.register('biography')} />
              <p className="text-xs text-muted-foreground">
                {t('profile.characters', {
                  count: biography.length,
                  max: PROFILE_BIOGRAPHY_MAX,
                })}
              </p>
              <FieldMessage id="biography-error" error={errors.biography} t={t} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="profileImage">
                {t('profile.profileImage')} ({t('profile.optional')})
              </Label>
              <Input
                id="profileImage"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setImageFile(file);
                  setRemoveImage(false);
                }}
              />
              {imagePreview ? (
                // Preview uses a blob URL created from an owned authenticated download.
                <img src={imagePreview} alt="" className="h-24 w-24 rounded-lg object-cover" />
              ) : null}
              {data.profile?.profileImage && !removeImage ? (
                <p className="text-xs text-muted-foreground">{t('profile.retainFile')}</p>
              ) : null}
              {data.profile?.profileImage || imageFile ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setImageFile(null);
                    setRemoveImage(true);
                    setImagePreview(null);
                  }}
                >
                  {t('profile.removeFile')}
                </Button>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="resume">
                {t('profile.resume')} ({t('profile.optional')})
              </Label>
              <Input
                id="resume"
                type="file"
                accept="application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setResumeFile(file);
                  setRemoveResume(false);
                }}
              />
              {resumeFile ? (
                <p className="text-sm">
                  {resumeFile.name} ({resumeFile.size} bytes)
                </p>
              ) : data.profile?.resume && !removeResume ? (
                <p className="text-sm">
                  {data.profile.resume.originalFilename} ({data.profile.resume.byteSize} bytes)
                </p>
              ) : null}
              {data.profile?.resume || resumeFile ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setResumeFile(null);
                    setRemoveResume(true);
                  }}
                >
                  {t('profile.removeFile')}
                </Button>
              ) : null}
            </div>

            {data.termsAcceptanceRequired ? (
              <div className="space-y-2">
                <label className="flex items-start gap-2 text-sm">
                  <input
                    id="termsAcceptance"
                    type="checkbox"
                    className="mt-1"
                    aria-invalid={errors.termsAcceptance ? true : undefined}
                    aria-describedby={errors.termsAcceptance ? 'termsAcceptance-error' : undefined}
                    {...form.register('termsAcceptance')}
                  />
                  <span>
                    {t('profile.terms')} ({t('profile.required')})
                  </span>
                </label>
                <FieldMessage id="termsAcceptance-error" error={errors.termsAcceptance} t={t} />
              </div>
            ) : null}
          </CardContent>
        </Card>

        {formError ? (
          <p className="text-sm text-destructive" role="alert">
            {formError instanceof Error && formError.message === PROFILE_MESSAGES.imageInvalid
              ? t('profile.validation.imageInvalid')
              : formError instanceof Error && formError.message === PROFILE_MESSAGES.resumeInvalid
                ? t('profile.validation.resumeInvalid')
                : resolveErrorMessage(formError, t, 'profile.saveError')}
          </p>
        ) : null}
        {saveSucceeded ? (
          <p className="text-sm text-foreground" role="status">
            {t('profile.saveSuccess')}
          </p>
        ) : null}

        <Button type="submit" loading={saveProfile.isPending} disabled={saveProfile.isPending}>
          {saveProfile.isPending ? t('common.saving') : t('common.save')}
        </Button>
      </form>
    </div>
  );
}
