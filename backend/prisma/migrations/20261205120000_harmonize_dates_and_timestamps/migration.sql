-- Harmonize how dates and timestamps are stored (issue #75).
--
-- Timestamps (createdAt, updatedAt) were stored as text in different formats:
-- "2026-04-11T10:00:00.000+00:00" (Prisma), "2026-04-11T10:00:00.000Z" (legacy scripts)
-- and "2026-04-11 10:00:00" (SQLite CURRENT_TIMESTAMP).
-- SQLite compares them as plain text, so mixed formats break sorting and range filters.
-- All of them are rewritten to the format Prisma writes: "YYYY-MM-DDTHH:MM:SS.SSS+00:00" (UTC).
--
-- Calendar dates (birthday, orderDate, ...) are ISO dates ("YYYY-MM-DD"):
-- - empty strings in optional date columns become NULL
-- - a time part is cut off without timezone conversion ("2019-07-03T23:00:00+02:00" -> "2019-07-03")
-- - unpadded dates are padded ("2019-7-3" -> "2019-07-03")
-- Values that are not a valid date stay untouched.
--
-- Finally, known typos in production dates are corrected (years like "0019" or "2222").

-- Timestamps
UPDATE "Article" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "Article" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "Client" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "Client" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "Car" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "Car" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "Order" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "Order" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "OrderPosition" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "OrderPosition" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "Document" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "Document" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");
UPDATE "DocumentPosition" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
WHERE typeof("createdAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt") IS NOT NULL AND "createdAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt");
UPDATE "DocumentPosition" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt")
WHERE typeof("updatedAt") = 'text' AND strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt") IS NOT NULL AND "updatedAt" <> strftime('%Y-%m-%dT%H:%M:%f+00:00', "updatedAt");

-- Client.birthday
UPDATE "Client" SET "birthday" = NULL WHERE trim("birthday") = '';
UPDATE "Client" SET "birthday" = substr("birthday", 1, 10)
WHERE "birthday" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("birthday", 1, 10)) = substr("birthday", 1, 10);
UPDATE "Client" SET "birthday" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("birthday", 1, 4), substr("birthday", 6, instr(substr("birthday", 6), '-') - 1), substr("birthday", 6 + instr(substr("birthday", 6), '-'))) AS value
  FROM "Client"
  WHERE "birthday" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "birthday" NOT GLOB '*[^0-9-]*'
    AND length("birthday") - length(replace("birthday", '-', '')) = 2
) AS padded
WHERE "Client".id = padded.id AND date(padded.value) = padded.value;
-- Car.firstRegistration
UPDATE "Car" SET "firstRegistration" = NULL WHERE trim("firstRegistration") = '';
UPDATE "Car" SET "firstRegistration" = substr("firstRegistration", 1, 10)
WHERE "firstRegistration" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("firstRegistration", 1, 10)) = substr("firstRegistration", 1, 10);
UPDATE "Car" SET "firstRegistration" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("firstRegistration", 1, 4), substr("firstRegistration", 6, instr(substr("firstRegistration", 6), '-') - 1), substr("firstRegistration", 6 + instr(substr("firstRegistration", 6), '-'))) AS value
  FROM "Car"
  WHERE "firstRegistration" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "firstRegistration" NOT GLOB '*[^0-9-]*'
    AND length("firstRegistration") - length(replace("firstRegistration", '-', '')) = 2
) AS padded
WHERE "Car".id = padded.id AND date(padded.value) = padded.value;
-- Car.oilChangeDate
UPDATE "Car" SET "oilChangeDate" = NULL WHERE trim("oilChangeDate") = '';
UPDATE "Car" SET "oilChangeDate" = substr("oilChangeDate", 1, 10)
WHERE "oilChangeDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("oilChangeDate", 1, 10)) = substr("oilChangeDate", 1, 10);
UPDATE "Car" SET "oilChangeDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("oilChangeDate", 1, 4), substr("oilChangeDate", 6, instr(substr("oilChangeDate", 6), '-') - 1), substr("oilChangeDate", 6 + instr(substr("oilChangeDate", 6), '-'))) AS value
  FROM "Car"
  WHERE "oilChangeDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "oilChangeDate" NOT GLOB '*[^0-9-]*'
    AND length("oilChangeDate") - length(replace("oilChangeDate", '-', '')) = 2
) AS padded
WHERE "Car".id = padded.id AND date(padded.value) = padded.value;
-- Car.inspectionDate
UPDATE "Car" SET "inspectionDate" = NULL WHERE trim("inspectionDate") = '';
UPDATE "Car" SET "inspectionDate" = substr("inspectionDate", 1, 10)
WHERE "inspectionDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("inspectionDate", 1, 10)) = substr("inspectionDate", 1, 10);
UPDATE "Car" SET "inspectionDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("inspectionDate", 1, 4), substr("inspectionDate", 6, instr(substr("inspectionDate", 6), '-') - 1), substr("inspectionDate", 6 + instr(substr("inspectionDate", 6), '-'))) AS value
  FROM "Car"
  WHERE "inspectionDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "inspectionDate" NOT GLOB '*[^0-9-]*'
    AND length("inspectionDate") - length(replace("inspectionDate", '-', '')) = 2
) AS padded
WHERE "Car".id = padded.id AND date(padded.value) = padded.value;
-- Car.timingBeltDate
UPDATE "Car" SET "timingBeltDate" = NULL WHERE trim("timingBeltDate") = '';
UPDATE "Car" SET "timingBeltDate" = substr("timingBeltDate", 1, 10)
WHERE "timingBeltDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("timingBeltDate", 1, 10)) = substr("timingBeltDate", 1, 10);
UPDATE "Car" SET "timingBeltDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("timingBeltDate", 1, 4), substr("timingBeltDate", 6, instr(substr("timingBeltDate", 6), '-') - 1), substr("timingBeltDate", 6 + instr(substr("timingBeltDate", 6), '-'))) AS value
  FROM "Car"
  WHERE "timingBeltDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "timingBeltDate" NOT GLOB '*[^0-9-]*'
    AND length("timingBeltDate") - length(replace("timingBeltDate", '-', '')) = 2
) AS padded
WHERE "Car".id = padded.id AND date(padded.value) = padded.value;
-- Order.orderDate
UPDATE "Order" SET "orderDate" = substr("orderDate", 1, 10)
WHERE "orderDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("orderDate", 1, 10)) = substr("orderDate", 1, 10);
UPDATE "Order" SET "orderDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("orderDate", 1, 4), substr("orderDate", 6, instr(substr("orderDate", 6), '-') - 1), substr("orderDate", 6 + instr(substr("orderDate", 6), '-'))) AS value
  FROM "Order"
  WHERE "orderDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "orderDate" NOT GLOB '*[^0-9-]*'
    AND length("orderDate") - length(replace("orderDate", '-', '')) = 2
) AS padded
WHERE "Order".id = padded.id AND date(padded.value) = padded.value;
-- Order.paymentDueDate
UPDATE "Order" SET "paymentDueDate" = NULL WHERE trim("paymentDueDate") = '';
UPDATE "Order" SET "paymentDueDate" = substr("paymentDueDate", 1, 10)
WHERE "paymentDueDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("paymentDueDate", 1, 10)) = substr("paymentDueDate", 1, 10);
UPDATE "Order" SET "paymentDueDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("paymentDueDate", 1, 4), substr("paymentDueDate", 6, instr(substr("paymentDueDate", 6), '-') - 1), substr("paymentDueDate", 6 + instr(substr("paymentDueDate", 6), '-'))) AS value
  FROM "Order"
  WHERE "paymentDueDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "paymentDueDate" NOT GLOB '*[^0-9-]*'
    AND length("paymentDueDate") - length(replace("paymentDueDate", '-', '')) = 2
) AS padded
WHERE "Order".id = padded.id AND date(padded.value) = padded.value;
-- Document.documentDate
UPDATE "Document" SET "documentDate" = substr("documentDate", 1, 10)
WHERE "documentDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("documentDate", 1, 10)) = substr("documentDate", 1, 10);
UPDATE "Document" SET "documentDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("documentDate", 1, 4), substr("documentDate", 6, instr(substr("documentDate", 6), '-') - 1), substr("documentDate", 6 + instr(substr("documentDate", 6), '-'))) AS value
  FROM "Document"
  WHERE "documentDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "documentDate" NOT GLOB '*[^0-9-]*'
    AND length("documentDate") - length(replace("documentDate", '-', '')) = 2
) AS padded
WHERE "Document".id = padded.id AND date(padded.value) = padded.value;
-- Document.paymentDueDate
UPDATE "Document" SET "paymentDueDate" = NULL WHERE trim("paymentDueDate") = '';
UPDATE "Document" SET "paymentDueDate" = substr("paymentDueDate", 1, 10)
WHERE "paymentDueDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]?*' AND date(substr("paymentDueDate", 1, 10)) = substr("paymentDueDate", 1, 10);
UPDATE "Document" SET "paymentDueDate" = padded.value
FROM (
  SELECT id, printf('%s-%02d-%02d', substr("paymentDueDate", 1, 4), substr("paymentDueDate", 6, instr(substr("paymentDueDate", 6), '-') - 1), substr("paymentDueDate", 6 + instr(substr("paymentDueDate", 6), '-'))) AS value
  FROM "Document"
  WHERE "paymentDueDate" GLOB '[0-9][0-9][0-9][0-9]-[0-9]*-[0-9]*' AND "paymentDueDate" NOT GLOB '*[^0-9-]*'
    AND length("paymentDueDate") - length(replace("paymentDueDate", '-', '')) = 2
) AS padded
WHERE "Document".id = padded.id AND date(padded.value) = padded.value;

-- Known typos in production dates.
-- Each update only applies while the wrong value is still stored.
-- Issued documents keep their snapshot values.

-- Order dates: createdAt was derived from the wrong order date by the legacy import, so it is corrected too.
-- It is set to the corrected date at 00:01, as the legacy import did for orders.
UPDATE "Order" SET "orderDate" = '2019-04-04', "createdAt" = '2019-04-04T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf204' AND "orderDate" = '0019-04-04';
UPDATE "Order" SET "orderDate" = '2020-09-20', "createdAt" = '2020-09-20T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf440' AND "orderDate" = '0020-09-20';
UPDATE "Order" SET "orderDate" = '2020-11-17', "createdAt" = '2020-11-17T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf452' AND "orderDate" = '0171-12-18';
UPDATE "Order" SET "orderDate" = '2021-01-29', "createdAt" = '2021-01-29T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf481' AND "orderDate" = '0202-01-29';
UPDATE "Order" SET "orderDate" = '2025-03-30', "createdAt" = '2025-03-30T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf1145' AND "orderDate" = '0225-03-30';

-- Payment due dates: order date + 7 days, the payment term of almost all orders.
UPDATE "Order" SET "paymentDueDate" = '2018-06-13' WHERE "orderNumber" = 'Auf143' AND "paymentDueDate" = '1820-06-13';
UPDATE "Order" SET "paymentDueDate" = '2019-05-03' WHERE "orderNumber" = 'Auf310' AND "paymentDueDate" = '4201-07-06';
UPDATE "Order" SET "paymentDueDate" = '2022-06-24' WHERE "orderNumber" = 'Auf673' AND "paymentDueDate" = '6292-09-24';
UPDATE "Order" SET "paymentDueDate" = '2023-12-19' WHERE "orderNumber" = 'Auf912' AND "paymentDueDate" = '2222-12-19';
UPDATE "Order" SET "paymentDueDate" = '2023-10-31' WHERE "orderNumber" = 'Auf933' AND "paymentDueDate" = '2325-10-31';
UPDATE "Order" SET "paymentDueDate" = '2024-02-26' WHERE "orderNumber" = 'Auf965' AND "paymentDueDate" = '3202-02-26';
UPDATE "Order" SET "paymentDueDate" = '2025-01-15' WHERE "orderNumber" = 'Auf1130' AND "paymentDueDate" = '12025-12-15';

-- First registration: the VIN model year and a car of the same model point to 2019.
UPDATE "Car" SET "firstRegistration" = '2019-08-28' WHERE "carNumber" = 'A246' AND "firstRegistration" = '20219-08-28';
