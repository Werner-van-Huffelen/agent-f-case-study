import { expect, type Page } from '@playwright/test';

/** The team's addresses from the profile: signing in with one signs in as that person (decision 182). */
const ADDRESS: [RegExp, string][] = [
  [/Finance lead/, 'dwight.schrute@nordlicht.example'],
  [/Tax advisor/, 'angela.martin@kanzlei-martin.example'],
  [/Managing director/, 'michael.scott@nordlicht.example'],
];

/** Opens the app and signs in as the role named; any password works. */
export async function signInAs(page: Page, role: RegExp) {
  const address = ADDRESS.find(([name]) => name.test(role.source))?.[1];
  if (!address) throw new Error(`No team address for ${role}`);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await page.getByLabel('E-mail').fill(address);
  await page.getByLabel('Password').fill('demo');
  await page.getByRole('button', { name: 'Sign in' }).click();
}
