# Frontend

Commands and the setup are described in [DEVELOPMENT.md](../DEVELOPMENT.md).

## Lists

The page, the rows per page and the search of a list are kept in the URL (`useTableData`), so they are still there after opening an entry and going back.
Opening the list from the menu starts it anew.

## Drafts of new entries

What the user enters for a new order, client or car is kept in the local storage of the browser until it is saved (`useNewEntityDraft`).
When the form for a new entry is opened again, a banner (`DraftBanner`) offers to continue or discard it.

- There is one draft per type and user; a newer one overwrites it, but not in the first 5 seconds after opening the form.
- Saving the entry, or closing the form and confirming that the entries are lost, removes the draft.
  Leaving the form in another way keeps it, e.g. with the back button, by an expired login or a crash of the browser.
- An order with only a car or a client selected gets no draft.
- Drafts are ignored after 3 days and removed the next time the app is loaded.
- Existing entries have no drafts, because they can be saved at any time.
- Drafts stay in the browser and at the address where they were entered: other devices, and the same app opened by IP address instead of its domain, do not see them.

## Duplicate warning

When the user enters a new car or client, the form shows existing ones that are probably the same (`DuplicateWarning`): cars with the same license plate or VIN, and clients with the same full name or company.
Upper and lower case, spaces and punctuation do not matter, and neither does the order of first and last name.
It is only a hint and saving stays possible, because a plate can move to another car and two people can share a name.

## Translations

The texts of the web interface are prepared for translation.
It is fixed to German for now (`DEFAULT_LANGUAGE` in `src/i18n/index.ts`); the English texts exist, but the language cannot be chosen yet.

- `src/i18n/index.ts` sets up [i18next](https://www.i18next.com/) with `react-i18next`.
- `src/i18n/locales/de.ts` holds the German texts, the reference for all languages; TypeScript checks every key used with `t()` against it.
- `src/i18n/locales/en.ts` holds the English texts; its type requires the same keys as German, and a unit test checks that both use the same placeholders.
- `src/i18n/locale.ts` holds the formats of each language: the MUI component and date picker texts, the dayjs locale of the date pickers and the `Intl` locale of dates and times (English uses British formats, with the day first).

To add a text, add its key to `de.ts` and `en.ts` and use it with `const { t } = useTranslation()` in the component.
Plurals use the i18next suffixes `_one` and `_other` with a `count` value.
To add a language, add a locale file typed like `en.ts`, register it in `src/i18n/index.ts` and add its formats to `src/i18n/locale.ts`.
The theme, the date pickers and the dates follow `i18n.language`, so a way to choose the language only needs to call `i18n.changeLanguage`.

Not translated, on purpose:

- documents for the shop's clients: invoices and offers in the browser (`DocumentView`), as PDF and as e-invoice
- emails, which the backend sends
- numbers and prices, which keep the German format, as on the documents
- error messages of the backend, which it sends in English
