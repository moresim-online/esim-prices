#!/usr/bin/env node
// Regenerates data/, countries/ and the CHANGELOG entry from the public
// price file https://moresim.online/ai/plans.json. Node 20+, no dependencies.
//
//   node scripts/update.mjs                 fetch from moresim.online
//   node scripts/update.mjs --from <file>   use a local copy of ai/plans.json
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://moresim.online';
export const PLANS_URL = `${SITE}/ai/plans.json`;
const FETCH_TIMEOUT_MS = 60_000;
const MAX_PLAN_DROP = 0.2;
const MAX_CHANGELOG_LINES = 150;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const round2 = (n) => Math.round(n * 100) / 100;

function volumeLabel(mb, lang) {
  if (mb < 1024) return lang === 'ru' ? `${mb} МБ` : `${mb} MB`;
  const gb = String(round2(mb / 1024));
  return lang === 'ru' ? `${gb.replace('.', ',')} ГБ` : `${gb} GB`;
}

function daysLabel(days, lang) {
  if (lang === 'en') return `${days} ${days === 1 ? 'day' : 'days'}`;
  const m10 = days % 10;
  const m100 = days % 100;
  const word = m10 === 1 && m100 !== 11 ? 'день'
    : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'дня' : 'дней';
  return `${days} ${word}`;
}

/** Turns the public ai/plans.json into flat, sorted plan rows and country rows. */
export function normalise(source) {
  if (!source || !Array.isArray(source.destinations)) {
    throw new Error('plans.json: no destinations array');
  }
  const plans = [];
  const countries = [];
  for (const d of source.destinations) {
    if (!d.slug || !Array.isArray(d.plans)) throw new Error(`plans.json: bad destination ${d.slug}`);
    const url = d.url || `${SITE}/destinations/${d.slug}`;
    countries.push({
      slug: d.slug,
      kind: d.kind,
      name_ru: d.name,
      name_en: d.name_en,
      price_from_rub: d.price_from ?? null,
      plans: d.plans.length,
      url,
    });
    for (const p of d.plans) {
      if (!Number.isInteger(p.id) || typeof p.price !== 'number') {
        throw new Error(`plans.json: bad plan in ${d.slug}`);
      }
      const vol = p.data_mb;
      const daily = p.type === 'daily';
      plans.push({
        id: p.id,
        country: d.slug,
        name_ru: `${d.name}: ${volumeLabel(vol, 'ru')}${daily ? ' в день' : ''} на ${daysLabel(p.days, 'ru')}`,
        name_en: `${d.name_en}: ${volumeLabel(vol, 'en')}${daily ? ' per day' : ''} for ${daysLabel(p.days, 'en')}`,
        gb: round2(vol / 1024),
        days: p.days,
        type: p.type,
        price_rub: p.price,
        networks: Array.isArray(p.networks) ? [...p.networks] : [],
        topup: Boolean(p.topup),
        note: p.note ?? null,
        buy_url: `${url}#plan-${p.id}`,
        checked: p.checked ?? source.updated ?? null,
      });
    }
  }
  const byCountry = (a, b) => a.country.localeCompare(b.country) || a.gb - b.gb || a.days - b.days || a.id - b.id;
  return {
    updated: source.updated ?? null,
    plans: plans.sort(byCountry),
    countries: countries.sort((a, b) => a.slug.localeCompare(b.slug)),
  };
}

const CSV_COLUMNS = ['id', 'country', 'name_ru', 'name_en', 'gb', 'days', 'type', 'price_rub', 'networks', 'topup', 'buy_url', 'checked'];

function csvCell(v) {
  const s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(plans) {
  const lines = [CSV_COLUMNS.join(',')];
  for (const p of plans) lines.push(CSV_COLUMNS.map((c) => csvCell(p[c])).join(','));
  return lines.join('\n') + '\n';
}

/** Compares two plan lists by id: price changes, added and removed plans. */
export function diffPlans(oldPlans, newPlans) {
  const oldById = new Map(oldPlans.map((p) => [p.id, p]));
  const newById = new Map(newPlans.map((p) => [p.id, p]));
  const changed = [];
  const added = [];
  const removed = [];
  for (const p of newPlans) {
    const o = oldById.get(p.id);
    if (!o) added.push(p);
    else if (o.price_rub !== p.price_rub) changed.push({ plan: p, from: o.price_rub, to: p.price_rub });
  }
  for (const o of oldPlans) if (!newById.has(o.id)) removed.push(o);
  return { changed, added, removed };
}

const rub = (n) => `${String(n).replace('.', ',')} ₽`;

/** Builds a CHANGELOG entry (markdown) or null when nothing changed. */
export function changelogEntry(date, diff, totals, isFirst = false) {
  const { changed, added, removed } = diff;
  if (!isFirst && !changed.length && !added.length && !removed.length) return null;
  const out = [`## ${date}`, ''];
  if (isFirst) {
    out.push(`- Первая публикация. Тарифов: ${totals.plans}, направлений: ${totals.countries}.`);
    return out.join('\n') + '\n';
  }
  out.push(`- Тарифов: ${totals.plans}, направлений: ${totals.countries}. Цена изменилась: ${changed.length}, новых: ${added.length}, снято: ${removed.length}.`);
  const lines = [
    ...changed.map((c) => `- ${c.plan.name_ru} (#${c.plan.id}): ${rub(c.from)} → ${rub(c.to)}`),
    ...added.map((p) => `- Новый: ${p.name_ru} (#${p.id}) — ${rub(p.price_rub)}`),
    ...removed.map((p) => `- Снят: ${p.name_ru} (#${p.id})`),
  ];
  out.push(...lines.slice(0, MAX_CHANGELOG_LINES));
  if (lines.length > MAX_CHANGELOG_LINES) out.push(`- …и ещё ${lines.length - MAX_CHANGELOG_LINES} строк, полный список — в истории data/plans.json.`);
  return out.join('\n') + '\n';
}

export function prependChangelog(current, entry) {
  const header = '# Changelog\n\nИзменения цен и состава тарифов MoreSim. Price and plan changes.\n';
  const body = current ? current.replace(/^# Changelog\n\n[^\n]*\n/, '') : '';
  return `${header}\n${entry}${body ? '\n' + body.replace(/^\n+/, '') : ''}`;
}

/** Markdown page for one destination with hand-written content. */
export function renderCountry(country, plans, roaming, operators) {
  const lines = [
    `# eSIM ${country.name_ru} — ${country.name_en}`,
    '',
    `Страница направления: ${country.url}`,
    '',
    `Цена «от»: ${country.price_from_rub != null ? rub(country.price_from_rub) : '—'} (самый дешёвый пакет от 1 ГБ, не суточный). Только мобильный интернет, без номера.`,
    '',
    '## Тарифы MoreSim',
    '',
    '| Тариф | Объём | Срок | Тип | Цена | Пополнение | Сети |',
    '|---|---:|---:|---|---:|---|---|',
  ];
  for (const p of plans) {
    lines.push(`| [${p.name_ru}](${p.buy_url}) | ${p.gb < 1 ? Math.round(p.gb * 1024) + ' МБ' : String(p.gb).replace('.', ',') + ' ГБ'} | ${p.days} | ${p.type === 'daily' ? 'суточный' : 'пакет'} | ${rub(p.price_rub)} | ${p.topup ? 'да' : 'нет'} | ${p.networks.join(', ')} |`);
  }
  const checked = plans[0]?.checked;
  if (checked) lines.push('', `Цены проверены: ${checked}.`);
  lines.push(
    '',
    '## Сколько гигабайт нужно на поездку',
    '',
    `- Неделя: ${SITE}/answers/gb-7-${country.slug}`,
    `- 10 дней: ${SITE}/answers/gb-10-${country.slug}`,
    `- Две недели: ${SITE}/answers/gb-14-${country.slug}`,
  );
  if (roaming && roaming.length) {
    lines.push(
      '',
      '## Роуминг операторов РФ (Москва)',
      '',
      '| Оператор | Пакет | Цена | Источник | Проверено |',
      '|---|---|---:|---|---|',
    );
    for (const r of roaming) {
      const op = operators[r.operator]?.name ?? r.operator;
      const checkedCell = r.owner_screenshot ? `${r.checked}, по скриншоту владельца` : r.checked;
      lines.push(`| ${op} | ${r.label.replace(/\|/g, '/')} | ${rub(r.price)} | [страница оператора](${r.url}) | ${checkedCell} |`);
    }
  }
  lines.push('', `Источник: ${SITE}/ai/plans.json. Данные: CC BY 4.0, «MoreSim, moresim.online».`, '');
  return lines.join('\n');
}

async function fetchJson(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'user-agent': 'moresim-esim-prices-updater (+https://github.com/moresim-online/esim-prices)' },
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function readJsonIfExists(path) {
  return existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : null;
}

function moscowDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(new Date());
}

async function main(argv) {
  const fromIdx = argv.indexOf('--from');
  const source = fromIdx >= 0
    ? JSON.parse(await readFile(argv[fromIdx + 1], 'utf8'))
    : await fetchJson(PLANS_URL);
  const data = normalise(source);
  if (!data.plans.length) throw new Error('plans.json: zero plans');

  const plansPath = join(ROOT, 'data/plans.json');
  const previous = await readJsonIfExists(plansPath);
  const oldPlans = previous?.plans ?? [];
  if (oldPlans.length && data.plans.length < oldPlans.length * (1 - MAX_PLAN_DROP)) {
    throw new Error(`plan count dropped ${oldPlans.length} → ${data.plans.length} (>20%), aborting`);
  }

  const date = moscowDate();
  const meta = { source: PLANS_URL, updated: data.updated, currency: 'RUB', licence: 'CC BY 4.0', attribution: 'MoreSim, moresim.online' };
  await writeFile(plansPath, JSON.stringify({ ...meta, count: data.plans.length, plans: data.plans }, null, 2) + '\n');
  await writeFile(join(ROOT, 'data/plans.csv'), toCsv(data.plans));
  await writeFile(join(ROOT, 'data/countries.json'), JSON.stringify({ ...meta, count: data.countries.length, countries: data.countries }, null, 2) + '\n');

  const roamingSrc = JSON.parse(await readFile(join(ROOT, 'data/sources/roaming.json'), 'utf8'));
  const roamingBySlug = new Map(roamingSrc.destinations.map((d) => [d.slug, d.plans]));
  const countriesDir = join(ROOT, 'countries');
  await mkdir(countriesDir, { recursive: true });
  for (const f of await readdir(countriesDir)) if (f.endsWith('.md')) await rm(join(countriesDir, f));
  for (const slug of roamingSrc.hand_content_slugs) {
    const country = data.countries.find((c) => c.slug === slug);
    if (!country) continue;
    const plans = data.plans.filter((p) => p.country === slug);
    await writeFile(join(countriesDir, `${slug}.md`), renderCountry(country, plans, roamingBySlug.get(slug), roamingSrc.operators));
  }

  const changelogPath = join(ROOT, 'CHANGELOG.md');
  const current = existsSync(changelogPath) ? await readFile(changelogPath, 'utf8') : '';
  const diff = diffPlans(oldPlans, data.plans);
  const entry = changelogEntry(date, diff, { plans: data.plans.length, countries: data.countries.length }, !previous);
  if (entry) await writeFile(changelogPath, prependChangelog(current, entry));
  console.log(`plans: ${data.plans.length}, countries: ${data.countries.length}, changed: ${diff.changed.length}, added: ${diff.added.length}, removed: ${diff.removed.length}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(`update failed: ${err.message}`);
    process.exit(1);
  });
}
