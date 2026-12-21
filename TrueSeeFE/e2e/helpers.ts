import { randomUUID } from 'node:crypto';
import {
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';

export const PASSWORD = 'Smoke1234';

export interface Member {
  id: string;
  email: string;
  name: string;
  /** Access token of this member's phone session. */
  token: string;
}

/** A new account, signed in on a "phone" through the API. */
export async function createMember(
  request: APIRequestContext,
  name: string,
): Promise<Member> {
  const unique = randomUUID().replaceAll('-', '').slice(0, 12);
  const email = `${unique}@example.test`;
  const registered = await request.post('/api/v1/auth/register', {
    data: { email, password: PASSWORD },
  });
  expect(registered.ok()).toBe(true);
  const body = (await registered.json()) as {
    user: { id: string };
    tokens: { accessToken: string };
  };
  const token = body.tokens.accessToken;
  const profile = await request.patch('/api/v1/users/me', {
    headers: { Authorization: `Bearer ${token}` },
    data: { username: `u${unique}`, displayName: name },
  });
  expect(profile.ok()).toBe(true);
  return { id: body.user.id, email, name, token };
}

export async function signIn(page: Page, member: Member): Promise<void> {
  await page.goto('/login');
  await page.getByPlaceholder('ID or Email').fill(member.email);
  await page.getByPlaceholder('Passkey').fill(PASSWORD);
  await page.getByPlaceholder('Passkey').press('Enter');
  await expect(page).toHaveURL(/\/home$/);
}

/** Errors the page raised by itself; a failed request while offline is not one. */
export function collectPageErrors(context: BrowserContext): string[] {
  const errors: string[] = [];
  context.on('weberror', (error) => errors.push(String(error.error())));
  return errors;
}
