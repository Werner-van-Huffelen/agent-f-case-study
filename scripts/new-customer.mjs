// npm run new-customer <id>
// Copies customers/_template/profile.json to customers/<id>/profile.json. Never overwrites.
// CUSTOMERS_DIR overrides the customers folder (used by the tests).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const customers = process.env.CUSTOMERS_DIR ?? join(root, 'customers');
const template = join(root, 'customers/_template/profile.json');

const id = process.argv[2];
if (!id) {
  console.error('Usage: npm run new-customer <id>   (for example: npm run new-customer acme-gmbh)');
  process.exit(1);
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
  console.error(`"${id}" can't be used as a customer id. Use lower-case letters, digits and hyphens (for example acme-gmbh).`);
  process.exit(1);
}

const target = join(customers, id, 'profile.json');
if (existsSync(target)) {
  console.error(`${target} already exists. Not overwriting it; edit that file, or pick another id.`);
  process.exit(1);
}

const profile = JSON.parse(readFileSync(template, 'utf8'));
profile.id = id;
mkdirSync(join(customers, id), { recursive: true });
delete profile.displayName; // left out: the engine's company name is used until the customer sets one
try {
  writeFileSync(target, JSON.stringify(profile, null, 2) + '\n', { flag: 'wx' }); // fails if the file appeared since the check
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error(`${target} already exists. Not overwriting it; edit that file, or pick another id.`);
  process.exit(1);
}

console.log(`Created ${target}

Fill in, in this order:
  1. displayName (optional: the engine's company name is used without it), locale, language and chartOfAccounts
  2. brand: accent, accentLight, accentDark (this customer's colours)
  3. roles: one per role id in the customer's engine output (summary.json users); a role you leave out gets the most restricted access
  4. vocabulary: the customer's own words (customer, supplier, invoice)
  5. priorities: leave it empty ({}) for the default order (tax, bookings, payments, ...); name only the parts that differ
  6. strings: names, descriptions and copy; English is required, other languages fall back to it

The profile is checked when the app loads it, and by "npm test".`);
