import type { Messages } from './messages/en';

type Join<Prefix extends string, Key extends string> = Prefix extends '' ? Key : `${Prefix}.${Key}`;

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? Join<Prefix, K>
    : T[K] extends Record<string, unknown>
      ? Leaves<T[K], Join<Prefix, K>>
      : never;
}[keyof T & string];

export type MessagePath = Leaves<Messages>;

function readMessage(source: unknown, path: string): string | undefined {
  let current: unknown = source;
  for (const key of path.split('.')) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === 'string' ? current : undefined;
}

export function translate(
  messages: Messages,
  path: MessagePath,
  vars?: Readonly<Record<string, string | number>>,
): string {
  const template = readMessage(messages, path) ?? path;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = vars[key];
    return value === undefined ? match : String(value);
  });
}
