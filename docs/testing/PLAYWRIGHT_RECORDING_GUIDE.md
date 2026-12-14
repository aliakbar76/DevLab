# راهنمای ضبط ویدیوی آموزشی Playwright و E2E — DevLab

این راهنما برای ضبط یک ویدیوی آموزشی دربارهٔ Playwright و تست End-to-End در مخزن DevLab نوشته شده است. اصطلاحات فنی انگلیسی حفظ شده‌اند.

## پیش‌نیازها

```bash
cd f:/Bagha/bagha.app/projects/DevLab
cp .env.e2e.example .env.e2e
pnpm install
pnpm e2e:install
```

## ترتیب پیشنهادی ضبط

### 1. مشکل تست دستی

توضیح دهید که تست دستی UI کند، تکرارناپذیر و مستعد خطاست.

### 2. Unit، Integration و E2E

- Unit: منطق کوچک  
- Integration: چند ماژول (مثلاً Vitest smoke در `apps/api/test/smoke.test.ts`)  
- E2E: مسیر واقعی Browser → Frontend → API → PostgreSQL  

### 3. نمایش اپلیکیشن DevLab

در صورت نیاز `pnpm docker:up` و `pnpm dev` (پورت‌های development). تأکید کنید تست‌های E2E از دیتابیس جداگانه استفاده می‌کنند.

### 4. محیط ایزولهٔ تست

فایل‌ها:

- `infrastructure/docker/docker-compose.e2e.yml`
- `.env.e2e.example`
- `tests/e2e/scripts/orchestrate.ts`

نکته: پورت E2E برابر است با Web `3110`، Admin `3111`، API `4500`، Postgres `5435`.

### 5. معرفی Playwright

بستهٔ `@devlab/e2e` در مسیر `tests/e2e`.

### 6. یک تست سادهٔ ساخت Project

فایل: `tests/e2e/specs/beginner/beginner-project-create.spec.ts`

### 7. اجرای headed

```bash
pnpm e2e:headed -- --project=beginner
```

یا:

```bash
pnpm --filter @devlab/e2e exec node ./scripts/run-e2e.mjs --headed --project=beginner
```

### 8. Locators و Assertions

نشان دهید `getByRole` و `getByLabel` چگونه به UI واقعی وصل می‌شوند.

### 9. Fixtures و Test Data

`tests/e2e/fixtures/index.ts` و `tests/e2e/factories/`.

### 10. Membership Isolation

فایل: `tests/e2e/specs/authorization/membership.spec.ts`  
ماتریس: `docs/testing/AUTHORIZATION_MATRIX.md`  
تأکید: demo identity ≠ production authentication.

### 11–15. Controlled Regression

1. اجرای تست persistence ساخت Project و مشاهدهٔ PASS  
2. ایجاد defect کنترل‌شده در worktree ایزوله (نه روی تغییرات کاربر)  
3. مشاهدهٔ FAIL + HTML report / Trace Viewer  
4. بازگرداندن کد  
5. PASS مجدد  

### 16. UI Mode

```bash
pnpm e2e:ui
```

### 17. Cross-browser

```bash
pnpm e2e:cross-browser
```

### 18. Suite نهایی

```bash
pnpm e2e
pnpm e2e:report
```

## مسیرهای مهم برای نمایش روی صفحه

| موضوع | مسیر |
| ----- | ---- |
| Beginner test | `tests/e2e/specs/beginner/beginner-project-create.spec.ts` |
| Orchestrator | `tests/e2e/scripts/orchestrate.ts` |
| DB guard | `tests/e2e/config/database-guard.ts` |
| Web projects UI | `apps/web/src/app/projects/page.tsx` |
| Membership 404 | `apps/api/src/membership/membership.service.ts` |
| راهنمای فنی | `docs/testing/PLAYWRIGHT_E2E_GUIDE.md` |
