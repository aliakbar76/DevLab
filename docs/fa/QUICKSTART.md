# راه‌اندازی سریع DevLab

DevLab یک آزمایشگاه آموزشی مدیریت پروژه است، نه یک محصول کامل. ورود واقعی به حساب در این نسخه وجود ندارد. هویت کاربر از فهرست کاربران نمایشی انتخاب می‌شود.

این دستورها را از ریشه مخزن اجرا کنید.

## پیش‌نیاز

- Node.js 20 یا جدیدتر
- pnpm 9 یا جدیدتر (این مخزن با pnpm 12 آزمایش شده است)
- Docker، برای PostgreSQL محلی

## نصب و اجرا

```bash
pnpm install

cp .env.example .env
cp .env packages/database/.env
cp .env apps/api/.env
cp .env apps/web/.env.local
cp .env apps/admin/.env.local

pnpm docker:up

pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm db:seed:demo

pnpm dev
```

`pnpm docker:up` پایگاه داده را روی پورت میزبان **5434** بالا می‌آورد (داخل کانتینر 5432). نام پایگاه و نقش هر دو `devlab` است. فایل `.env.example` همین آدرس را دارد. همین دستور Redis را نیز روی `127.0.0.1:6380` برای محدودسازی نرخ درخواست‌ها اجرا می‌کند.

`pnpm db:seed` داده پایه را می‌نویسد (۵ کاربر و ۳ پروژه). `pnpm db:seed:demo` مجموعه غنی‌تر محلی را بدون پاک کردن پایگاه آزمایش سرتاسری اضافه می‌کند. جزئیات محافظ و تفاوت این دو در [داده نمایشی](../demo-data/README.md) است.

## آدرس‌ها

| بخش | آدرس |
| --- | --- |
| وب | http://localhost:3000 |
| مدیریت | http://localhost:3001 |
| API | http://localhost:3500 |
| مستندات API | http://localhost:3500/docs |

زبان پیش‌فرض رابط فارسی است. برای انگلیسی، سوییچر زبان را در نوار بالا یا در تنظیمات عوض کنید. انتخاب در کوکی `devlab.locale` می‌ماند.

کاربر پیش‌فرض Ava Chen است. در وب، سوییچر کاربر نمایشی را عوض کنید. درخواست‌ها با سربرگ `x-demo-user-id` ارسال می‌شوند. این ورود به حساب نیست.

## دستورهای بعدی

```bash
pnpm db:seed:demo:reset
pnpm docker:down
pnpm typecheck
pnpm build
```

`pnpm db:seed:demo:reset` فقط وقتی همه ردیف‌ها را پاک می‌کند که اتصال، پایگاه تأییدشده محلی `devlab` روی همان پورتی باشد که در `.env` ریشه آمده است. پایگاه آزمایش سرتاسری (پورت 5435 و نام `devlab_e2e`) را رد می‌کند.

## سندهای مرتبط

- [سامانه طراحی](../design-system/README.md)
- [ترجمه و راست‌به‌چپ](../i18n/README.md)
- [داده نمایشی](../demo-data/README.md)
- [تصویرهای بازبینی طراحی](../design-review/README.md)
