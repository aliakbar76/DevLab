import { TaskStatus } from '@prisma/client';

/**
 * Rich local demo dataset.
 * Baseline user and project ids match prisma/seed.ts so the original five
 * people and three projects stay stable. E2E keeps using seed.ts on its own
 * database. New rows use the cldemo prefix.
 */

const PERSIAN_TEXT = /[\u0600-\u06FF]/;
const CUID_LIKE = /^c[^\s-]{8,}$/i;
const CLOCK_ORIGIN = Date.UTC(2026, 10, 1, 8, 0, 0);

export type DemoUser = {
  id: string;
  name: string;
  email: string;
  username: string;
  usernameNormalized: string;
  emailNormalized: string;
  mobile: string;
  mobileNormalized: string;
  isAdmin: boolean;
};

export type DemoProject = {
  id: string;
  name: string;
  description: string;
  updatedAt: Date;
};

export type DemoMembership = {
  id: string;
  userId: string;
  projectId: string;
};

export type DemoTask = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  assigneeId: string | null;
  updatedAt: Date;
};

export type DemoDataset = {
  users: DemoUser[];
  projects: DemoProject[];
  memberships: DemoMembership[];
  tasks: DemoTask[];
};

type UserKey =
  | 'ava'
  | 'marcus'
  | 'sofia'
  | 'noah'
  | 'elena'
  | 'leila'
  | 'arman'
  | 'maya'
  | 'kenji'
  | 'priya'
  | 'jonas'
  | 'fatima'
  | 'hugo'
  | 'yara'
  | 'owen'
  | 'nina'
  | 'samir'
  | 'chloe'
  | 'reza'
  | 'hannah';

type TaskRow = [string, string, TaskStatus, UserKey | null, string?];

type ProjectDraft = {
  key: string;
  id: string;
  name: string;
  description: string;
  recency: number;
  members: UserKey[];
  tasks: TaskRow[];
};

export function fixedId(prefix: string, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 0 || sequence > 999_999_999_999_999) {
    throw new Error(`Invalid demo id sequence ${sequence} for ${prefix}.`);
  }
  const id = `${prefix}${String(sequence).padStart(15, '0')}`;
  if (prefix.length !== 10 || id.length !== 25) {
    throw new Error(`Demo id prefix ${prefix} must be 10 characters.`);
  }
  return id;
}

function demoTimestamp(recency: number, index: number): Date {
  return new Date(CLOCK_ORIGIN + (recency * 20 + index) * 60 * 60 * 1000);
}

function demoUser(
  id: string,
  name: string,
  email: string,
  mobileIndex: number,
  isAdmin = false,
): DemoUser {
  const emailNormalized = email.toLowerCase();
  const username = emailNormalized.split('@')[0] ?? emailNormalized;
  const mobile = `+4479111${String(mobileIndex).padStart(5, '0')}`;
  return {
    id,
    name,
    email: emailNormalized,
    emailNormalized,
    username,
    usernameNormalized: username,
    mobile,
    mobileNormalized: mobile,
    isAdmin,
  };
}

const USERS: Record<UserKey, DemoUser> = {
  ava: demoUser('clseeduser000000000000001', 'Ava Chen', 'ava.chen@devlab.local', 1, true),
  marcus: demoUser('clseeduser000000000000002', 'Marcus Reed', 'marcus.reed@devlab.local', 2),
  sofia: demoUser('clseeduser000000000000003', 'Sofia Alvarez', 'sofia.alvarez@devlab.local', 3),
  noah: demoUser('clseeduser000000000000004', 'Noah Patel', 'noah.patel@devlab.local', 4),
  elena: demoUser('clseeduser000000000000005', 'Elena Brooks', 'elena.brooks@devlab.local', 5),
  leila: demoUser(fixedId('cldemouser', 6), 'Leila Karimi', 'leila.karimi@devlab.local', 6),
  arman: demoUser(fixedId('cldemouser', 7), 'Arman Hosseini', 'arman.hosseini@devlab.local', 7),
  maya: demoUser(fixedId('cldemouser', 8), 'Maya Okonkwo', 'maya.okonkwo@devlab.local', 8),
  kenji: demoUser(fixedId('cldemouser', 9), 'Kenji Sato', 'kenji.sato@devlab.local', 9),
  priya: demoUser(fixedId('cldemouser', 10), 'Priya Nair', 'priya.nair@devlab.local', 10),
  jonas: demoUser(fixedId('cldemouser', 11), 'Jonas Keller', 'jonas.keller@devlab.local', 11),
  fatima: demoUser(fixedId('cldemouser', 12), 'Fatima El-Sayed', 'fatima.elsayed@devlab.local', 12),
  hugo: demoUser(fixedId('cldemouser', 13), 'Hugo Martins', 'hugo.martins@devlab.local', 13),
  yara: demoUser(fixedId('cldemouser', 14), 'Yara Haddad', 'yara.haddad@devlab.local', 14),
  owen: demoUser(fixedId('cldemouser', 15), 'Owen Blake', 'owen.blake@devlab.local', 15),
  nina: demoUser(fixedId('cldemouser', 16), 'Nina Volkova', 'nina.volkova@devlab.local', 16),
  samir: demoUser(fixedId('cldemouser', 17), 'Samir Ghosh', 'samir.ghosh@devlab.local', 17),
  chloe: demoUser(fixedId('cldemouser', 18), 'Chloe Nguyen', 'chloe.nguyen@devlab.local', 18),
  reza: demoUser(fixedId('cldemouser', 19), 'Reza Ahmadi', 'reza.ahmadi@devlab.local', 19),
  hannah: demoUser(fixedId('cldemouser', 20), 'Hannah Berg', 'hannah.berg@devlab.local', 20),
};

const USER_ORDER: UserKey[] = [
  'ava',
  'marcus',
  'sofia',
  'noah',
  'elena',
  'leila',
  'arman',
  'maya',
  'kenji',
  'priya',
  'jonas',
  'fatima',
  'hugo',
  'yara',
  'owen',
  'nina',
  'samir',
  'chloe',
  'reza',
  'hannah',
];

const PLATFORM_ID = 'clseedproj000000000000001';
const COLLABORATION_ID = 'clseedproj000000000000002';
const DEVELOPER_EXPERIENCE_ID = 'clseedproj000000000000003';

const PROJECTS: ProjectDraft[] = [
  {
    key: 'platform',
    id: PLATFORM_ID,
    name: 'Platform Foundations',
    description: 'Baseline infrastructure and shared engineering practices for DevLab.',
    recency: 50,
    members: ['ava', 'marcus', 'sofia'],
    tasks: [],
  },
  {
    key: 'collaboration',
    id: COLLABORATION_ID,
    name: 'Collaboration Workspace',
    description: 'Project boards, task flows, and teammate visibility.',
    recency: 60,
    members: ['ava', 'sofia', 'noah'],
    tasks: [],
  },
  {
    key: 'developerExperience',
    id: DEVELOPER_EXPERIENCE_ID,
    name: 'Developer Experience',
    description: 'Local tooling, documentation, and onboarding polish.',
    recency: 70,
    members: ['marcus', 'noah', 'elena'],
    tasks: [],
  },
  {
    key: 'api',
    id: fixedId('cldemoproj', 4),
    name: 'API Contract Studio',
    description:
      'Design the HTTP contracts before the UI depends on them. قراردادها را قبل از رابط کاربری تثبیت کنید.',
    recency: 140,
    members: ['ava', 'marcus', 'leila', 'arman', 'maya'],
    tasks: [
      [
        'Publish the error catalog',
        'Document 400, 401, 404, and 409 before the interface ships.',
        TaskStatus.DONE,
        'ava',
        'فهرست خطاها را قبل از رابط کاربری منتشر کنید.',
      ],
      [
        'Freeze pagination query params',
        'Keep take and skip names stable so clients do not fork the query string.',
        TaskStatus.DONE,
        'marcus',
      ],
      [
        'Note idempotent project create',
        'Describe what a repeated create should do once real auth exists.',
        TaskStatus.IN_PROGRESS,
        'leila',
        'رفتار ایجاد تکراری را در قرارداد بنویسید.',
      ],
      [
        'Label demo identity as a fixture',
        'The header selects a local user. It is not authentication.',
        TaskStatus.DONE,
        'arman',
      ],
      [
        'Add task transition examples',
        'Show legal status moves with one sample body each.',
        TaskStatus.TODO,
        'maya',
        'برای هر تغییر وضعیت یک نمونه بدنه بیاورید.',
      ],
      [
        'Contract test for foreign projects',
        'A non-member receives 404 and learns nothing about the project.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
      [
        'Drop unused member fields',
        'Previews expose id, name, and email only.',
        TaskStatus.TODO,
        null,
      ],
      [
        'Review nullable descriptions',
        'Empty copy and null copy should render the same empty state.',
        TaskStatus.IN_PROGRESS,
        'ava',
        'توضیح خالی و null باید یک حالت خالی بسازند.',
      ],
      [
        'Keep the status enum small',
        'TODO, IN_PROGRESS, and DONE are the only workflow states.',
        TaskStatus.DONE,
        'ava',
      ],
      [
        'Changelog the dashboard totals',
        'Record projects, active tasks, completed tasks, and completion percent.',
        TaskStatus.TODO,
        'ava',
      ],
      [
        'Reject unknown task status',
        'Validation fails closed when a client invents a status.',
        TaskStatus.TODO,
        'ava',
        'وضعیت ناشناخته باید رد شود.',
      ],
      [
        'Sample the demo user header',
        'One curl example is enough for the local workshop.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
      [
        'Summarize contract rules',
        'Zod schemas in the contracts package are the source of truth.',
        TaskStatus.TODO,
        'ava',
        'طرح‌های Zod منبع حقیقت قرارداد هستند.',
      ],
      [
        'Align OpenAPI with Zod',
        'Swagger should describe the same bodies the API actually accepts.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
    ],
  },
  {
    key: 'design',
    id: fixedId('cldemoproj', 5),
    name: 'Design System Lab',
    description:
      'Shared visual language for the web and admin apps. زبان بصری مشترک برای وب و مدیریت.',
    recency: 130,
    members: ['ava', 'sofia', 'priya', 'chloe', 'yara'],
    tasks: [
      [
        'Name color and type tokens',
        'Semantic names outlive the first palette.',
        TaskStatus.DONE,
        'ava',
        'نام نشانه‌ها باید معنایی باشد نه نام رنگ.',
      ],
      [
        'Lock button sizes',
        'Default, small, and icon buttons share one height scale.',
        TaskStatus.DONE,
        'sofia',
      ],
      [
        'Reserve an empty-state slot',
        'Lists need a title, a sentence, and one action.',
        TaskStatus.IN_PROGRESS,
        'priya',
      ],
      [
        'Check focus ring contrast',
        'Keyboard users must see focus on both light and dark surfaces.',
        TaskStatus.TODO,
        'chloe',
        'حلقه تمرکز در هر دو زمینه باید دیده شود.',
      ],
      [
        'Pad for right-to-left layout',
        'Persian copy needs logical padding, not left-only margins.',
        TaskStatus.IN_PROGRESS,
        'yara',
        'فاصله‌گذاری باید منطقی باشد تا راست‌به‌چپ نشکند.',
      ],
      [
        'Trap focus in dialogs',
        'Tab stays inside an open dialog until it closes.',
        TaskStatus.TODO,
        'ava',
      ],
      [
        'Stop skeleton layout shift',
        'Placeholder blocks match the final card height.',
        TaskStatus.TODO,
        null,
      ],
      [
        'Tune status badge colors',
        'TODO, in progress, and done stay distinct without relying on color alone.',
        TaskStatus.IN_PROGRESS,
        'sofia',
      ],
      [
        'Keep hover from moving cards',
        'Border and background can change. The box size cannot.',
        TaskStatus.TODO,
        'priya',
      ],
      [
        'Document the spacing scale',
        'Four steps are enough for the baseline screens.',
        TaskStatus.DONE,
        'chloe',
        'چهار پله فاصله برای صفحه‌های پایه کافی است.',
      ],
      [
        'Place form errors under the field',
        'The message sits with the input that failed.',
        TaskStatus.TODO,
        'yara',
      ],
      [
        'Review dark surface tokens',
        'Cards stay one step above the page background.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
    ],
  },
  {
    key: 'observe',
    id: fixedId('cldemoproj', 6),
    name: 'Observability Desk',
    description:
      'Logs and timings that help a student debug locally. لاگ و زمان‌بندی برای اشکال‌زدایی محلی.',
    recency: 120,
    members: ['ava', 'noah', 'kenji', 'jonas', 'nina'],
    tasks: [
      [
        'Add a request id to API logs',
        'One id should tie a failed call to the matching log line.',
        TaskStatus.DONE,
        'ava',
      ],
      [
        'Time the dashboard query',
        'Log how long the membership-scoped aggregate takes.',
        TaskStatus.IN_PROGRESS,
        'noah',
        'زمان پرس‌وجوی داشبورد را ثبت کنید.',
      ],
      [
        'Set a slow-list threshold',
        'Warn when the project list query passes 200 milliseconds locally.',
        TaskStatus.TODO,
        'kenji',
      ],
      [
        'Keep health checks cheap',
        'Readiness should not scan every task.',
        TaskStatus.DONE,
        'jonas',
      ],
      [
        'Do not log demo emails',
        'Logs can carry the user id. They should not carry the address.',
        TaskStatus.IN_PROGRESS,
        'nina',
        'ایمیل کاربر دمو را در لاگ ننویسید.',
      ],
      [
        'Explain the count query',
        'Capture a query plan before adding an index.',
        TaskStatus.TODO,
        null,
      ],
      [
        'Draft the error-rate note',
        'A local panel can show failed requests from this session.',
        TaskStatus.TODO,
        'ava',
      ],
      [
        'Trace a task status update',
        'Follow one PATCH from the client to the row.',
        TaskStatus.IN_PROGRESS,
        'noah',
      ],
      [
        'Log seed duration',
        'The demo seed should say how long the upserts took.',
        TaskStatus.TODO,
        'kenji',
      ],
      [
        'Measure membership checks',
        'A single lookup should decide 404 versus access.',
        TaskStatus.TODO,
        'jonas',
      ],
      [
        'Write a local debugging checklist',
        'Database, API port, and demo header are the first three checks.',
        TaskStatus.IN_PROGRESS,
        'nina',
        'اول پایگاه، درگاه API، و سربرگ کاربر دمو را بررسی کنید.',
      ],
    ],
  },
  {
    key: 'release',
    id: fixedId('cldemoproj', 7),
    name: 'Release Train',
    description:
      'A calm checklist for versioning and the changelog. چک‌لیست آرام برای نسخه‌گذاری و فهرست تغییرات.',
    recency: 110,
    members: ['ava', 'elena', 'hugo', 'owen', 'reza'],
    tasks: [
      [
        'Split the changelog by audience',
        'Students need behavior changes, not file lists.',
        TaskStatus.DONE,
        'ava',
      ],
      [
        'Write the version bump checklist',
        'Contracts, API, and both frontends move together.',
        TaskStatus.IN_PROGRESS,
        'elena',
        'نسخه قرارداد و API باید با هم جلو برود.',
      ],
      [
        'Mention migration order',
        'Release notes should say which migration runs first.',
        TaskStatus.TODO,
        'hugo',
      ],
      [
        'Describe a bad-seed rollback',
        'Reset is allowed only on the approved demo database.',
        TaskStatus.TODO,
        'owen',
        'بازنشانی فقط روی پایگاه دموی تاییدشده مجاز است.',
      ],
      [
        'Tag the baseline branch',
        'Episode work branches from a known tag.',
        TaskStatus.DONE,
        'reza',
      ],
      [
        'Freeze demo ids in the notes',
        'Ava and the three original projects keep their ids.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
      [
        'List episode screenshots',
        'Capture the dashboard, a project, and an empty state.',
        TaskStatus.TODO,
        null,
      ],
      [
        'Verify ports before announcing',
        'Demo Postgres is not the e2e port.',
        TaskStatus.TODO,
        'elena',
      ],
      [
        'Document the reset flag',
        'Say plainly that reset deletes every user and project on the demo database.',
        TaskStatus.IN_PROGRESS,
        'hugo',
        'پرچم بازنشانی همه ردیف‌های پایگاه دمو را پاک می‌کند.',
      ],
      [
        'Gate on the smoke test',
        'Do not call a build ready when the API smoke test is red.',
        TaskStatus.TODO,
        'owen',
      ],
      [
        'Publish known limitations',
        'Demo identity and the local admin view are intentional gaps.',
        TaskStatus.TODO,
        'reza',
      ],
    ],
  },
  {
    key: 'migration',
    id: fixedId('cldemoproj', 8),
    name: 'Data Migration Workshop',
    description:
      'Prisma migrations with an explicit rollback story. مهاجرت پایگاه داده با مسیر بازگشت مشخص.',
    recency: 40,
    members: ['marcus', 'leila', 'samir', 'hannah', 'fatima'],
    tasks: [
      [
        'Review cascade deletes',
        'Deleting a project removes its tasks and memberships.',
        TaskStatus.DONE,
        'marcus',
        'حذف پروژه باید کارها و عضویت‌ها را هم بردارد.',
      ],
      [
        'Name the next migration',
        'The folder name should say what changed, not only the date.',
        TaskStatus.IN_PROGRESS,
        'leila',
      ],
      [
        'Skip speculative indexes',
        'Add an index when a plan shows a sequential scan that matters.',
        TaskStatus.TODO,
        'samir',
      ],
      [
        'Practice reset on demo only',
        'The workshop database is devlab. The e2e database stays untouched.',
        TaskStatus.TODO,
        'hannah',
        'بازنشانی تمرینی فقط روی پایگاه devlab انجام شود.',
      ],
      [
        'Plan a column backfill',
        'New required fields need a default or a staged rollout.',
        TaskStatus.TODO,
        'fatima',
      ],
      [
        'Check enum additions',
        'Postgres enums grow by adding values, not by rewriting history.',
        TaskStatus.IN_PROGRESS,
        null,
      ],
      [
        'Ban unbounded destructive SQL',
        'A migration that deletes rows needs a written reason.',
        TaskStatus.DONE,
        'marcus',
      ],
      [
        'Compare the shadow database',
        'Drift should fail the migration before it reaches the demo data.',
        TaskStatus.TODO,
        'leila',
      ],
      ['Note lock timeouts', 'A long lock on Task will stall the board.', TaskStatus.TODO, 'samir'],
      [
        'Practice expand and contract',
        'Add the new shape, ship readers, then remove the old shape.',
        TaskStatus.IN_PROGRESS,
        'hannah',
        'اول شکل جدید را اضافه کنید و بعد شکل قدیمی را بردارید.',
      ],
    ],
  },
  {
    key: 'auth',
    id: fixedId('cldemoproj', 9),
    name: 'Auth Boundary',
    description:
      'Membership checks that hide projects you do not belong to. بررسی عضویت تا پروژه دیگران دیده نشود.',
    recency: 100,
    members: ['ava', 'sofia', 'noah', 'arman', 'owen'],
    tasks: [
      [
        'Hide projects behind 404',
        'Non-members get the same response as a missing id.',
        TaskStatus.DONE,
        'ava',
        'غیرعضو باید همان پاسخ نبودن پروژه را ببیند.',
      ],
      [
        'Require assignees to be members',
        'A task cannot be handed to someone outside the project.',
        TaskStatus.DONE,
        'sofia',
      ],
      [
        'Scope the dashboard aggregate',
        'Status counts include only projects the current user belongs to.',
        TaskStatus.IN_PROGRESS,
        'noah',
      ],
      [
        'Keep foreign tasks off the list',
        'Assignment alone is not membership.',
        TaskStatus.TODO,
        'arman',
        'واگذاری کار بدون عضویت کافی نیست.',
      ],
      [
        'Repeat that the header is a fixture',
        'Production boot must keep refusing demo identity.',
        TaskStatus.IN_PROGRESS,
        'owen',
      ],
      [
        'Test a cross-user read',
        'Ava cannot open a project that only Marcus belongs to.',
        TaskStatus.TODO,
        'ava',
      ],
      [
        'Reject a missing header',
        'The API returns 401 when no demo user is selected.',
        TaskStatus.DONE,
        null,
      ],
      [
        'Keep admin totals separate',
        'The local admin view is global. The workspace home is not.',
        TaskStatus.TODO,
        'sofia',
      ],
      [
        'Point at a future auth episode',
        'Real sessions replace the header later. Membership rules stay.',
        TaskStatus.TODO,
        'noah',
      ],
      [
        'Review guard order',
        'Identity resolves first. Membership is checked inside the service.',
        TaskStatus.IN_PROGRESS,
        'arman',
        'اول هویت حل شود و بعد عضویت در سرویس بررسی شود.',
      ],
    ],
  },
  {
    key: 'mobile',
    id: fixedId('cldemoproj', 10),
    name: 'Mobile Client Spike',
    description:
      'A thin client experiment against the same API. آزمایش یک کلاینت سبک روی همان API.',
    recency: 30,
    members: ['elena', 'maya', 'kenji', 'yara', 'chloe'],
    tasks: [
      [
        'Reuse the task statuses',
        'The phone client does not invent a fourth column.',
        TaskStatus.TODO,
        'elena',
      ],
      [
        'Sketch an offline draft',
        'A draft can sit on the device until the API accepts it.',
        TaskStatus.TODO,
        'maya',
        'پیش‌نویس می‌تواند تا پذیرش API روی دستگاه بماند.',
      ],
      [
        'Layout the project list',
        'Titles stay readable at a narrow width.',
        TaskStatus.IN_PROGRESS,
        'kenji',
      ],
      [
        'Do not fork the API',
        'Mobile calls the same membership-scoped routes.',
        TaskStatus.TODO,
        'yara',
      ],
      [
        'Define pull to refresh',
        'Refreshing reloads projects and does not duplicate them.',
        TaskStatus.TODO,
        'chloe',
      ],
      [
        'Show the membership empty state',
        'A user with no projects gets a sentence and a create action.',
        TaskStatus.IN_PROGRESS,
        null,
        'کاربر بدون پروژه یک جمله و یک دکمه ساخت ببیند.',
      ],
      [
        'Try Persian digits on counts',
        'fa-IR formatting is a client concern, not a second stored value.',
        TaskStatus.TODO,
        'elena',
      ],
      [
        'Deep link to a task',
        'A link opens the task only when the user is a member.',
        TaskStatus.TODO,
        'maya',
      ],
      [
        'Note cache invalidation',
        'Creating a task refreshes that project board.',
        TaskStatus.IN_PROGRESS,
        'kenji',
      ],
      [
        'Park the native release',
        'This spike is a learning exercise, not a store submission.',
        TaskStatus.TODO,
        'yara',
      ],
    ],
  },
  {
    key: 'quality',
    id: fixedId('cldemoproj', 11),
    name: 'Quality Gates',
    description:
      'Lint, types, and tests that must pass before merge. لینت، نوع، و تست قبل از ادغام.',
    recency: 90,
    members: ['ava', 'marcus', 'priya', 'jonas', 'reza'],
    tasks: [
      [
        'Typecheck the API',
        'The workspace home response must match the contract.',
        TaskStatus.DONE,
        'ava',
      ],
      [
        'Lint the seed script',
        'Demo data can be bilingual. Comments and identifiers stay in English.',
        TaskStatus.DONE,
        'marcus',
        'متن دمو می‌تواند دوزبانه باشد. شناسه‌ها انگلیسی می‌مانند.',
      ],
      [
        'Test the demo URL guard',
        'e2e, test, and prod targets are refused before a connection.',
        TaskStatus.DONE,
        'priya',
      ],
      [
        'Cover dashboard scope in smoke',
        'A task outside the membership must not appear.',
        TaskStatus.IN_PROGRESS,
        'jonas',
        'کار خارج از عضویت نباید در دود دیده شود.',
      ],
      [
        'Keep assertions on behavior',
        'Tests check who can see a project, not the query shape.',
        TaskStatus.TODO,
        'reza',
      ],
      [
        'Assert dataset counts',
        'The demo seed fails fast when the catalog drifts.',
        TaskStatus.DONE,
        'ava',
      ],
      [
        'Leave Playwright on its database',
        'End-to-end tests keep using seed.ts and the e2e port.',
        TaskStatus.TODO,
        null,
      ],
      [
        'Stabilize list order',
        'Equal timestamps need a second sort key.',
        TaskStatus.IN_PROGRESS,
        'marcus',
      ],
      [
        'Build contracts before the API',
        'The API types come from the contracts package build.',
        TaskStatus.TODO,
        'priya',
      ],
      [
        'Re-read the 404 tests',
        'Missing and forbidden projects share one status.',
        TaskStatus.TODO,
        'jonas',
      ],
      [
        'Do not seed e2e from the demo script',
        'The demo guard rejects that database by name and port.',
        TaskStatus.DONE,
        'reza',
        'اسکریپت دمو نباید پایگاه آزمون انتهابهانتها را پر کند.',
      ],
      [
        'Keep failure text free of secrets',
        'A refused seed names the field that mismatched, not the password.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
    ],
  },
  {
    key: 'incident',
    id: fixedId('cldemoproj', 12),
    name: 'Incident Review Board',
    description: 'Practice writing blameless incident notes. یادداشت حادثه بدون سرزنش افراد.',
    recency: 80,
    members: ['ava', 'elena', 'nina', 'samir', 'hannah'],
    tasks: [
      [
        'Draft a blameless template',
        'Impact, timeline, detection, and follow-up. No personal blame.',
        TaskStatus.DONE,
        'ava',
        'قالب یادداشت باید اثر، زمان‌خط، و کار بعدی را داشته باشد.',
      ],
      [
        'Timeline a failed migration',
        'Write the minutes from the first error to the restored demo data.',
        TaskStatus.IN_PROGRESS,
        'elena',
      ],
      [
        'Record what was checked first',
        'Connection target, database name, and current user.',
        TaskStatus.TODO,
        'nina',
      ],
      [
        'State impact in one sentence',
        'The board was empty because the seed landed in the wrong database.',
        TaskStatus.TODO,
        'samir',
        'اثر را در یک جمله بنویسید.',
      ],
      [
        'File follow-ups as tasks',
        'The review creates work. It does not hide it in a doc comment.',
        TaskStatus.IN_PROGRESS,
        'hannah',
      ],
      [
        'Remove blame from the summary',
        'The note names the missing guard, not a person.',
        TaskStatus.DONE,
        null,
      ],
      [
        'Link the guarding test',
        'A regression test is the proof the same miss will be caught.',
        TaskStatus.TODO,
        'ava',
      ],
      [
        'Write restore steps',
        'On the approved demo database, reset and seed again.',
        TaskStatus.IN_PROGRESS,
        'elena',
        'بازیابی یعنی بازنشانی و بذر دوباره روی پایگاه تاییدشده.',
      ],
      [
        'Note clock skew on updatedAt',
        'Recent lists need an explicit timestamp, not insert order alone.',
        TaskStatus.TODO,
        'nina',
      ],
      [
        'Decide when reset is refused',
        'Wrong host, wrong database, wrong user, or the e2e port.',
        TaskStatus.DONE,
        'samir',
      ],
      [
        'Draft the workshop message',
        'Tell students the demo data was rebuilt and their local notes were not.',
        TaskStatus.TODO,
        'hannah',
      ],
      [
        'Close the loop in the changelog',
        'The incident follow-up ships when the guard test is green.',
        TaskStatus.IN_PROGRESS,
        'ava',
      ],
    ],
  },
  {
    key: 'onboarding',
    id: fixedId('cldemoproj', 13),
    name: 'Onboarding Sandbox',
    description: 'An empty project for first-week exercises. پروژه خالی برای تمرین هفته اول.',
    recency: 20,
    members: ['ava', 'leila', 'hugo'],
    tasks: [],
  },
  {
    key: 'research',
    id: fixedId('cldemoproj', 14),
    name: 'Research Notes',
    description:
      'A parking lot for ideas that are not scheduled yet. جایی برای ایده‌هایی که هنوز زمان‌بندی نشده‌اند.',
    recency: 10,
    members: ['sofia', 'fatima', 'kenji'],
    tasks: [],
  },
];

const BASELINE_MEMBERSHIPS: Array<{ id: string; user: UserKey; projectId: string }> = [
  { id: 'clseedmemb000000000000001', user: 'ava', projectId: PLATFORM_ID },
  { id: 'clseedmemb000000000000002', user: 'marcus', projectId: PLATFORM_ID },
  { id: 'clseedmemb000000000000003', user: 'sofia', projectId: PLATFORM_ID },
  { id: 'clseedmemb000000000000004', user: 'ava', projectId: COLLABORATION_ID },
  { id: 'clseedmemb000000000000005', user: 'sofia', projectId: COLLABORATION_ID },
  { id: 'clseedmemb000000000000006', user: 'noah', projectId: COLLABORATION_ID },
  { id: 'clseedmemb000000000000007', user: 'marcus', projectId: DEVELOPER_EXPERIENCE_ID },
  { id: 'clseedmemb000000000000008', user: 'noah', projectId: DEVELOPER_EXPERIENCE_ID },
  { id: 'clseedmemb000000000000009', user: 'elena', projectId: DEVELOPER_EXPERIENCE_ID },
];

const BASELINE_TASKS: Array<{
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  assignee: UserKey | null;
}> = [
  {
    id: 'clseedtask000000000000001',
    projectId: PLATFORM_ID,
    title: 'Define workspace layout',
    description: 'Confirm monorepo package boundaries and app ports.',
    status: TaskStatus.DONE,
    assignee: 'ava',
  },
  {
    id: 'clseedtask000000000000002',
    projectId: PLATFORM_ID,
    title: 'Wire PostgreSQL locally',
    description: 'Docker Compose service with reproducible credentials.',
    status: TaskStatus.DONE,
    assignee: 'marcus',
  },
  {
    id: 'clseedtask000000000000003',
    projectId: PLATFORM_ID,
    title: 'Document baseline scope',
    description: 'Capture intentional omissions for future episodes.',
    status: TaskStatus.IN_PROGRESS,
    assignee: 'sofia',
  },
  {
    id: 'clseedtask000000000000004',
    projectId: PLATFORM_ID,
    title: 'Add health endpoint',
    description: 'Simple readiness check for local smoke tests.',
    status: TaskStatus.TODO,
    assignee: 'ava',
  },
  {
    id: 'clseedtask000000000000005',
    projectId: PLATFORM_ID,
    title: 'Review Prisma relations',
    description: 'Validate FK cascade behavior for projects and tasks.',
    status: TaskStatus.TODO,
    assignee: null,
  },
  {
    id: 'clseedtask000000000000006',
    projectId: COLLABORATION_ID,
    title: 'Project list view',
    description: 'Membership-scoped project listing for the web app.',
    status: TaskStatus.DONE,
    assignee: 'ava',
  },
  {
    id: 'clseedtask000000000000007',
    projectId: COLLABORATION_ID,
    title: 'Task board statuses',
    description: 'Support TODO, IN_PROGRESS, and DONE transitions.',
    status: TaskStatus.IN_PROGRESS,
    assignee: 'sofia',
  },
  {
    id: 'clseedtask000000000000008',
    projectId: COLLABORATION_ID,
    title: 'Assignee picker',
    description: 'Limit assignees to project members only.',
    status: TaskStatus.IN_PROGRESS,
    assignee: 'noah',
  },
  {
    id: 'clseedtask000000000000009',
    projectId: COLLABORATION_ID,
    title: 'Empty state polish',
    description: 'Clear CTAs when a project has no tasks yet.',
    status: TaskStatus.TODO,
    assignee: 'sofia',
  },
  {
    id: 'clseedtask000000000000010',
    projectId: COLLABORATION_ID,
    title: 'Delete confirmation',
    description: 'Confirm before destructive project deletion.',
    status: TaskStatus.TODO,
    assignee: null,
  },
  {
    id: 'clseedtask000000000000011',
    projectId: COLLABORATION_ID,
    title: 'Demo user switcher',
    description: 'Local-only identity fixture for educational flows.',
    status: TaskStatus.DONE,
    assignee: 'ava',
  },
  {
    id: 'clseedtask000000000000012',
    projectId: DEVELOPER_EXPERIENCE_ID,
    title: 'Seed script idempotency',
    description: 'Re-running seed must not invent new demo records.',
    status: TaskStatus.DONE,
    assignee: 'marcus',
  },
  {
    id: 'clseedtask000000000000013',
    projectId: DEVELOPER_EXPERIENCE_ID,
    title: 'Shared UI package',
    description: 'Extract reusable primitives for web and admin.',
    status: TaskStatus.IN_PROGRESS,
    assignee: 'elena',
  },
  {
    id: 'clseedtask000000000000014',
    projectId: DEVELOPER_EXPERIENCE_ID,
    title: 'Admin stats endpoint',
    description: 'Single aggregate endpoint for the local dashboard.',
    status: TaskStatus.TODO,
    assignee: 'noah',
  },
  {
    id: 'clseedtask000000000000015',
    projectId: DEVELOPER_EXPERIENCE_ID,
    title: 'Episode branch docs',
    description: 'Explain how educational branches stay isolated.',
    status: TaskStatus.TODO,
    assignee: 'elena',
  },
  {
    id: 'clseedtask000000000000016',
    projectId: DEVELOPER_EXPERIENCE_ID,
    title: 'Lint and format configs',
    description: 'Shared ESLint and Prettier across the monorepo.',
    status: TaskStatus.DONE,
    assignee: 'marcus',
  },
  {
    id: 'clseedtask000000000000017',
    projectId: PLATFORM_ID,
    title: 'OpenAPI documentation',
    description: 'Expose Swagger UI for the baseline REST API.',
    status: TaskStatus.IN_PROGRESS,
    assignee: 'marcus',
  },
  {
    id: 'clseedtask000000000000018',
    projectId: COLLABORATION_ID,
    title: 'Theme preferences',
    description: 'Light and dark mode toggle in settings.',
    status: TaskStatus.TODO,
    assignee: 'noah',
  },
];

function requireUser(key: UserKey): DemoUser {
  const user = USERS[key];
  if (!user) {
    throw new Error(`Missing demo user ${key}.`);
  }
  return user;
}

function taskDescription(english: string, persian: string | undefined): string {
  if (!persian) {
    return english;
  }
  return `${english} ${persian}`;
}

function assertDemoDataset(dataset: DemoDataset): void {
  const { users, projects, memberships, tasks } = dataset;

  if (users.length !== 20) {
    throw new Error(`Expected 20 demo users, got ${users.length}.`);
  }
  if (projects.length !== 14) {
    throw new Error(`Expected 14 demo projects, got ${projects.length}.`);
  }
  if (memberships.length < 50 || memberships.length > 60) {
    throw new Error(`Expected 50-60 memberships, got ${memberships.length}.`);
  }
  if (tasks.length !== 120) {
    throw new Error(`Expected 120 demo tasks, got ${tasks.length}.`);
  }

  const userIds = new Set<string>();
  const emails = new Set<string>();
  for (const user of users) {
    if (userIds.has(user.id) || emails.has(user.email) || !CUID_LIKE.test(user.id)) {
      throw new Error(`Invalid demo user row ${user.email}.`);
    }
    userIds.add(user.id);
    emails.add(user.email);
  }

  const baselineUserIds = USER_ORDER.slice(0, 5).map((key) => requireUser(key).id);
  for (const id of baselineUserIds) {
    if (!users.some((user) => user.id === id)) {
      throw new Error(`Baseline user ${id} is missing from the demo dataset.`);
    }
  }
  for (const user of users) {
    const baseline = baselineUserIds.includes(user.id);
    if (!baseline && !user.id.startsWith('cldemouser')) {
      throw new Error(`Extra demo user ${user.id} must use the cldemouser prefix.`);
    }
  }

  const projectIds = new Set<string>();
  for (const project of projects) {
    if (projectIds.has(project.id) || !CUID_LIKE.test(project.id)) {
      throw new Error(`Invalid demo project ${project.name}.`);
    }
    projectIds.add(project.id);
  }
  for (const id of [PLATFORM_ID, COLLABORATION_ID, DEVELOPER_EXPERIENCE_ID]) {
    if (!projectIds.has(id)) {
      throw new Error(`Baseline project ${id} is missing from the demo dataset.`);
    }
  }

  const membersByProject = new Map<string, Set<string>>();
  const membershipIds = new Set<string>();
  const pairs = new Set<string>();
  for (const membership of memberships) {
    if (
      membershipIds.has(membership.id) ||
      !CUID_LIKE.test(membership.id) ||
      !userIds.has(membership.userId) ||
      !projectIds.has(membership.projectId)
    ) {
      throw new Error(`Invalid demo membership ${membership.id}.`);
    }
    const pair = `${membership.userId}:${membership.projectId}`;
    if (pairs.has(pair)) {
      throw new Error(`Duplicate membership ${pair}.`);
    }
    membershipIds.add(membership.id);
    pairs.add(pair);
    const members = membersByProject.get(membership.projectId) ?? new Set<string>();
    members.add(membership.userId);
    membersByProject.set(membership.projectId, members);
  }

  const avaMemberships = memberships.filter((membership) => membership.userId === USERS.ava.id);
  if (avaMemberships.length < 8) {
    throw new Error(`Ava should belong to many projects, found ${avaMemberships.length}.`);
  }

  const taskIds = new Set<string>();
  const statusCounts: Record<TaskStatus, number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    DONE: 0,
  };
  let unassigned = 0;
  for (const task of tasks) {
    if (taskIds.has(task.id) || !CUID_LIKE.test(task.id) || !projectIds.has(task.projectId)) {
      throw new Error(`Invalid demo task ${task.id}.`);
    }
    if (task.assigneeId !== null) {
      const members = membersByProject.get(task.projectId);
      if (!members?.has(task.assigneeId)) {
        throw new Error(`Task ${task.id} is assigned to a non-member.`);
      }
    } else {
      unassigned += 1;
    }
    taskIds.add(task.id);
    statusCounts[task.status] += 1;
  }

  if (unassigned < 5) {
    throw new Error(`Expected several unassigned tasks, found ${unassigned}.`);
  }
  for (const status of [TaskStatus.TODO, TaskStatus.IN_PROGRESS, TaskStatus.DONE]) {
    if (statusCounts[status] < 10) {
      throw new Error(`Expected a spread of ${status} tasks, found ${statusCounts[status]}.`);
    }
  }

  const tasksByProject = new Map<string, number>();
  for (const task of tasks) {
    tasksByProject.set(task.projectId, (tasksByProject.get(task.projectId) ?? 0) + 1);
  }
  for (const name of ['Onboarding Sandbox', 'Research Notes']) {
    const project = projects.find((item) => item.name === name);
    if (!project || (tasksByProject.get(project.id) ?? 0) !== 0) {
      throw new Error(`${name} should be an empty project.`);
    }
  }

  const persianProjects = projects.filter((project) =>
    PERSIAN_TEXT.test(project.description),
  ).length;
  const persianTasks = tasks.filter((task) => PERSIAN_TEXT.test(task.description)).length;
  const englishTasks = tasks.filter((task) => !PERSIAN_TEXT.test(task.description)).length;
  if (persianProjects < 8 || persianTasks < 20 || englishTasks < 18) {
    throw new Error(
      `Expected mixed Persian and English copy (projects ${persianProjects}, Persian tasks ${persianTasks}, English tasks ${englishTasks}).`,
    );
  }
}

export function buildDemoDataset(): DemoDataset {
  const users = USER_ORDER.map((key) => requireUser(key));
  const projects: DemoProject[] = PROJECTS.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    updatedAt: demoTimestamp(project.recency, 0),
  }));

  const recencyByProject = new Map(PROJECTS.map((project) => [project.id, project.recency]));
  const memberships: DemoMembership[] = BASELINE_MEMBERSHIPS.map((membership) => ({
    id: membership.id,
    userId: requireUser(membership.user).id,
    projectId: membership.projectId,
  }));

  let membershipSequence = 1;
  for (const project of PROJECTS) {
    if (!project.id.startsWith('cldemoproj')) {
      continue;
    }
    for (const member of project.members) {
      memberships.push({
        id: fixedId('cldemomemb', membershipSequence),
        userId: requireUser(member).id,
        projectId: project.id,
      });
      membershipSequence += 1;
    }
  }

  const tasks: DemoTask[] = BASELINE_TASKS.map((task, index) => ({
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    description: task.description,
    status: task.status,
    assigneeId: task.assignee ? requireUser(task.assignee).id : null,
    updatedAt: demoTimestamp(recencyByProject.get(task.projectId) ?? 0, index),
  }));

  let taskSequence = 1;
  for (const project of PROJECTS) {
    project.tasks.forEach((row, index) => {
      const [title, english, status, assignee, persian] = row;
      tasks.push({
        id: fixedId('cldemotask', taskSequence),
        projectId: project.id,
        title,
        description: taskDescription(english, persian),
        status,
        assigneeId: assignee ? requireUser(assignee).id : null,
        updatedAt: demoTimestamp(project.recency, index),
      });
      taskSequence += 1;
    });
  }

  const dataset = { users, projects, memberships, tasks };
  assertDemoDataset(dataset);
  return dataset;
}
