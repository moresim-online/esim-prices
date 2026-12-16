import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalise, diffPlans, changelogEntry, prependChangelog, toCsv } from '../scripts/update.mjs';

const source = {
  updated: '2026-12-14',
  destinations: [
    { kind: 'country', slug: 'turkey', name: 'Турция', name_en: 'Turkey', url: 'https://moresim.online/destinations/turkey', price_from: 300,
      plans: [
        { id: 2, checked: '2026-12-14', data_mb: 3072, days: 15, price: 500, type: 'fixed', topup: true, note: null, networks: ['A', 'B'] },
        { id: 1, checked: '2026-12-14', data_mb: 1024, days: 7, price: 300, type: 'daily', topup: false, note: 'x', networks: ['A'] },
      ] },
    { kind: 'country', slug: 'armenia', name: 'Армения', name_en: 'Armenia', price_from: 200,
      plans: [{ id: 3, data_mb: 500, days: 1, price: 90, type: 'fixed', networks: [] }] },
  ],
};

test('normalise flattens and sorts plans with names, gb and buy url', () => {
  const { plans, countries } = normalise(source);
  assert.deepEqual(plans.map((p) => p.id), [3, 1, 2]);
  assert.equal(countries[0].slug, 'armenia');
  assert.equal(countries[0].url, 'https://moresim.online/destinations/armenia');
  const t = plans.find((p) => p.id === 2);
  assert.equal(t.gb, 3);
  assert.equal(t.name_ru, 'Турция: 3 ГБ на 15 дней');
  assert.equal(t.name_en, 'Turkey: 3 GB for 15 days');
  assert.equal(t.buy_url, 'https://moresim.online/destinations/turkey#plan-2');
  assert.equal(plans.find((p) => p.id === 1).name_ru, 'Турция: 1 ГБ в день на 7 дней');
  assert.equal(plans.find((p) => p.id === 3).name_ru, 'Армения: 500 МБ на 1 день');
  assert.equal(plans.find((p) => p.id === 3).checked, '2026-12-14');
});

test('normalise rejects a malformed file', () => {
  assert.throws(() => normalise({}), /no destinations/);
  assert.throws(() => normalise({ destinations: [{ slug: 'x', plans: [{ id: 'a' }] }] }), /bad plan/);
});

test('csv escapes and joins networks', () => {
  const csv = toCsv(normalise(source).plans);
  assert.match(csv.split('\n')[0], /^id,country,/);
  assert.match(csv, /A; B/);
});

test('diffPlans finds price changes, new and removed plans', () => {
  const old = normalise(source).plans;
  const next = old.filter((p) => p.id !== 3).map((p) => (p.id === 2 ? { ...p, price_rub: 450 } : p));
  next.push({ ...old[0], id: 9 });
  const d = diffPlans(old, next);
  assert.deepEqual(d.changed.map((c) => [c.plan.id, c.from, c.to]), [[2, 500, 450]]);
  assert.deepEqual(d.added.map((p) => p.id), [9]);
  assert.deepEqual(d.removed.map((p) => p.id), [3]);
});

test('changelogEntry is null without changes and lists price moves', () => {
  const plans = normalise(source).plans;
  assert.equal(changelogEntry('2026-12-15', diffPlans(plans, plans), { plans: 3, countries: 2 }), null);
  const next = plans.map((p) => (p.id === 2 ? { ...p, price_rub: 450.5 } : p));
  const e = changelogEntry('2026-12-15', diffPlans(plans, next), { plans: 3, countries: 2 });
  assert.match(e, /^## 2026-12-15/);
  assert.match(e, /Цена изменилась: 1/);
  assert.match(e, /#2\): 500 ₽ → 450,5 ₽/);
  assert.match(changelogEntry('2026-12-15', diffPlans([], plans), { plans: 3, countries: 2 }, true), /Первая публикация/);
});

test('prependChangelog puts the newest entry first', () => {
  const first = prependChangelog('', '## 2026-12-14\n\n- a\n');
  const second = prependChangelog(first, '## 2026-12-15\n\n- b\n');
  assert.ok(second.startsWith('# Changelog'));
  assert.ok(second.indexOf('2026-12-15') < second.indexOf('2026-12-14'));
  assert.equal(second.match(/# Changelog/g).length, 1);
});
