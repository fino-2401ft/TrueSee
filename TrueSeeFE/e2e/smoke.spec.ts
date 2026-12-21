import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { collectPageErrors, createMember, PASSWORD, signIn } from './helpers';

test('sign up, stay signed in after a reload, sign out', async ({ page }) => {
  const errors = collectPageErrors(page.context());
  const unique = randomUUID().replaceAll('-', '').slice(0, 12);
  await page.goto('/register');
  await page.getByPlaceholder('Full Name').fill('Smoke Tester');
  await page.getByPlaceholder('Username').fill(`s${unique}`);
  await page.getByPlaceholder('Email Address').fill(`${unique}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(PASSWORD);
  await page.getByPlaceholder('Confirm Password').fill(PASSWORD);
  await page.getByTestId('register-submit').click();
  await expect(page).toHaveURL(/\/home$/);

  await page.reload();
  await expect(page.getByText("What's on your mind?").first()).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);

  await page.goto('/settings');
  await page.getByText('Log out').click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/home');
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test('write a post and see it again after a reload', async ({
  page,
  request,
}) => {
  const errors = collectPageErrors(page.context());
  const member = await createMember(request, 'Post Writer');
  await signIn(page, member);
  const text = `Smoke post ${randomUUID()}`;
  await page.getByText("What's on your mind?").first().click();
  await page.getByPlaceholder("What's on your mind?").fill(text);
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByText(text)).toBeVisible();

  await page.goto('/profile');
  await expect(page.getByText(text)).toBeVisible();
  expect(errors).toEqual([]);
});

test('chat with a phone, both ways', async ({ page, request }) => {
  const errors = collectPageErrors(page.context());
  const [me, friend] = await Promise.all([
    createMember(request, 'Web Member'),
    createMember(request, 'Phone Friend'),
  ]);
  const phone = { Authorization: `Bearer ${friend.token}` };
  // Only people who follow each other can start a chat.
  for (const [from, to] of [
    [me, friend],
    [friend, me],
  ] as const) {
    const followed = await request.post(`/api/v1/users/${to.id}/follow`, {
      headers: { Authorization: `Bearer ${from.token}` },
    });
    expect(followed.ok()).toBe(true);
  }
  const created = await request.post('/api/v1/conversations', {
    headers: phone,
    data: { type: 'DIRECT', peerUserId: me.id },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const messages = `/api/v1/conversations/${id}/messages`;
  const fromPhone = async (body: string): Promise<void> => {
    const sent = await request.post(messages, {
      headers: phone,
      data: { clientMessageId: randomUUID(), kind: 'TEXT', body },
    });
    expect(sent.ok()).toBe(true);
  };

  await fromPhone('Hello from the phone');
  await signIn(page, me);
  await page.goto('/messenger');
  await page.getByText('Phone Friend').last().click();
  await expect(page.getByText('Hello from the phone').last()).toBeVisible();

  await page.getByPlaceholder('Message...').fill('Hello from the web');
  await page.getByPlaceholder('Message...').press('Enter');
  await expect(async () => {
    const list = await request.get(messages, { headers: phone });
    expect(await list.text()).toContain('Hello from the web');
  }).toPass();

  // Arrives over the socket, without a reload.
  await fromPhone('Second from the phone');
  await expect(page.getByText('Second from the phone').last()).toBeVisible();
  expect(errors).toEqual([]);
});

test('deepfake check runs in the browser', async ({ page, request }) => {
  // No clip with a face may be kept in the repository, so CI only opens the screen.
  const clip = process.env.E2E_CLIP as string | undefined;
  const member = await createMember(request, 'Clip Checker');
  await signIn(page, member);
  await page.goto('/deepfake');
  const importVideo = page.getByRole('button', { name: 'Import video' });
  await expect(importVideo).toBeVisible();
  if (!clip) return;
  const chooser = page.waitForEvent('filechooser');
  await importVideo.click();
  await (await chooser).setFiles(clip);
  await expect(page.getByText(/\d+%/).first()).toBeVisible({
    timeout: 45_000,
  });
  test.info().annotations.push({
    type: 'result',
    description: await page.locator('body').innerText(),
  });
});
