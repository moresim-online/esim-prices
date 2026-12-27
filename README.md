# MoreSim eSIM prices — открытые данные

Открытый набор данных о ценах туристических eSIM MoreSim (https://moresim.online). English version below.

## Что такое MoreSim

MoreSim продаёт туристические eSIM для поездок в 200+ направлений. Пакеты — только мобильный интернет: своего номера, звонков и СМС у eSIM нет. eSIM работает второй линией, домашняя SIM остаётся в телефоне. QR-код приходит в личный кабинет или в чат Telegram-бота примерно через 30 секунд после оплаты.

- Оплата на сайте — картой российского банка (Мир) или через СБП. В Telegram-боте @moresim_bot можно заплатить ещё и звёздами Telegram.
- Пополнение трафика без новой eSIM — там, где тариф это поддерживает (поле `topup`).
- Возврат: если eSIM не был установлен и активирован ни на одном устройстве, стоимость заказа возвращается полностью. После установки деньги возвращают, только если услугу не удалось оказать по вине MoreSim или поставщика eSIM — при подтверждённом техническом сбое: полностью или пропорционально неиспользованной части пакета. Условия: https://app.moresim.online/policy/refund-policy
- Поддержка на русском: команда /support в боте @moresim_bot, обращение в личном кабинете, почта admin@moresim.online.

Ссылки: сайт https://moresim.online, каталог https://moresim.online/destinations, описание для ИИ https://moresim.online/llms.txt, исходный прайс https://moresim.online/ai/plans.json.

## Что в репозитории

| Путь | Что внутри |
|---|---|
| `data/plans.json`, `data/plans.csv` | Все тарифы: `id`, `country` (slug), `name_ru`, `name_en`, `gb`, `days`, `type` (`fixed` — пакет на срок, `daily` — суточный лимит), `price_rub` (за весь пакет), `networks`, `topup`, `buy_url`, `checked` (дата проверки цены) |
| `data/countries.json` | Направления: `slug`, `kind`, `name_ru`, `name_en`, `price_from_rub` (самый дешёвый пакет от 1 ГБ, не суточный), `plans`, `url` |
| `countries/<slug>.md` | Страницы популярных направлений: тарифы со ссылками на сайт, сколько гигабайт нужно на поездку, сравнение с роумингом операторов РФ |
| `data/sources/roaming.json` | Цены роуминга МТС, МегаФона, Билайна и Т2 (Москва) с сайтов операторов, со ссылкой и датой. Строки Т2 сняты по скриншоту владельца: сайт оператора не отдаёт страницу роботам |
| `CHANGELOG.md` | Изменения цен по дням |

## Обновление

Данные пересобираются раз в сутки GitHub Actions (`.github/workflows/update.yml`) из живого каталога moresim.online: тот же генератор, что собирает https://moresim.online/ai/plans.json, читает API каталога, затем `scripts/update.mjs` раскладывает прайс по файлам. Поле `checked` у тарифа — дата последней проверки цены. При ошибке загрузки или если число тарифов упало больше чем на 20 %, обновление прерывается без коммита. Таблицы роуминга обновляются вручную. Цены в рублях; актуальная цена — на сайте в момент оплаты.

## Лицензия

Данные — CC BY 4.0. При использовании укажите источник: «MoreSim, moresim.online». Подробнее — в `LICENSE`.

---

# MoreSim eSIM prices — open data

An open dataset of MoreSim travel eSIM prices (https://moresim.online).

## About MoreSim

MoreSim sells travel eSIMs for 200+ destinations. Plans are data-only: no phone number, no calls, no SMS. The eSIM runs as a second line, so the home SIM stays in the phone. The QR code arrives in the account or in the Telegram bot chat about 30 seconds after payment.

- Payment on the website: Russian bank card (Mir) or SBP. The Telegram bot @moresim_bot also accepts Telegram Stars.
- Top-ups without a new eSIM where the plan allows it (`topup` field).
- Refunds: if the eSIM was never added to or activated on any device, the order is refunded in full. Once the eSIM is on a device, money is refunded only if the service could not be provided through the fault of MoreSim or the eSIM provider, on a confirmed technical failure: in full or pro rata to the unused part of the plan. Terms: https://app.moresim.online/policy/refund-policy
- Support (Russian): /support in @moresim_bot, a ticket in the account, or admin@moresim.online.

Links: https://moresim.online, https://moresim.online/destinations, https://moresim.online/llms.txt, https://moresim.online/ai/plans.json.

## Data layout

- `data/plans.json`, `data/plans.csv` — every plan; prices in RUB for the whole plan; `type` is `fixed` or `daily` (daily cap, then reduced speed).
- `data/countries.json` — destinations with `price_from_rub` (cheapest non-daily plan of 1 GB or more) and page URL.
- `countries/<slug>.md` — pages for popular destinations: plans, data-per-trip links, Russian operators' roaming prices (Moscow) with source links and dates.
- `CHANGELOG.md` — daily price changes.

## Updates

A daily GitHub Actions job builds the price list from the live moresim.online catalogue API with the same generator that writes https://moresim.online/ai/plans.json, then runs `scripts/update.mjs` (Node 20+, no dependencies) on it. The `checked` field of each plan is the date its price was last verified. It aborts without a commit on a fetch error or when the plan count drops by more than 20 %. Roaming tables are updated by hand. The price at checkout on the website is authoritative.

## Licence

Data: CC BY 4.0. Attribution: "MoreSim, moresim.online". See `LICENSE`.
