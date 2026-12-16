-- Fix implausible timestamps left over from the legacy import.
-- Each update only applies while the wrong value is still stored.

-- Order Auf891 has the order date "2006-04-21" (typo), and its createdAt was derived from it.
-- Its offer 06-04-001-K is dated 2023-10-11, between the orders Auf890 (2023-10-07) and Auf892 (2023-10-28).
-- The payment due date keeps its 7 days after the order date; the issued offer keeps its number.
UPDATE "Order" SET "orderDate" = '2023-10-11', "paymentDueDate" = '2023-10-18', "createdAt" = '2023-10-11T00:01:00.000+00:00'
WHERE "orderNumber" = 'Auf891' AND "orderDate" = '2006-04-21';

-- Imported documents have createdAt = documentDate plus one minute per number of the month.
-- 26-04-001 was the only one left with a time of the day of the import.
-- It gets 00:09 to stay after 26-03-007 (00:07) and 26-03-008 (00:08) of the same day.
UPDATE "Document" SET "createdAt" = '2026-04-03T00:09:00.000+00:00'
WHERE "documentNumber" = '26-04-001' AND "createdAt" = '2026-04-11T17:38:22.000+00:00';

-- The legacy app stored no creation date for articles.
-- The backfill after the import (scripts/2026-04-11-2-fix-all-timestamps.js) derived it from the number in the article id
-- (2020-01-01 plus one minute per number), which gave dates from 2020 to 2077 that mean nothing.
-- Imported articles get the date of their first use in an order or document instead (2020-01-01 if never used),
-- with one second per article of the same day (by id) so that they keep a stable sort order.
-- Articles created in the app since the import (2026-04-11T14:42:27.187Z) keep their real createdAt;
-- the condition on the current time catches the imported article that got a date in the future.
UPDATE "Article" SET "createdAt" = dated."createdAt"
FROM (
  SELECT "id", strftime('%Y-%m-%dT%H:%M:%f+00:00', "firstUse", '+' || (ROW_NUMBER() OVER (PARTITION BY "firstUse" ORDER BY "id") - 1) || ' seconds') AS "createdAt"
  FROM (
    SELECT a."id", coalesce((
      SELECT min(used."date") FROM (
        SELECT o."orderDate" AS "date" FROM "OrderPosition" p JOIN "Order" o ON o."id" = p."orderId" WHERE p."articleId" = a."id"
        UNION ALL
        SELECT d."documentDate" FROM "DocumentPosition" p JOIN "Document" d ON d."id" = p."documentId" WHERE p."articleId" = a."id"
      ) AS used
      WHERE date(used."date") = used."date"
    ), '2020-01-01') AS "firstUse"
    FROM "Article" a
    WHERE a."createdAt" <= '2026-04-11T14:42:27.187+00:00' OR a."createdAt" > strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')
  )
) AS dated
WHERE "Article"."id" = dated."id";
