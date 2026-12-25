-- Remove records that were created twice.
-- The dialogs for new orders, cars and clients stayed on "new" after saving, so saving again created a copy.
-- "keptId" is the copy that is in use: it has the documents, orders or cars, or it is the later one if none has any.
-- Each copy is only removed while it is unchanged since this migration was written ("createdAt" and "updatedAt"),
-- its kept record still exists and nothing refers to it.
-- Orders 1261 and 1262 look similar, but have different positions and documents of their own.

CREATE TABLE "_DuplicateRecord" (
  "type" TEXT NOT NULL,
  "id" INTEGER NOT NULL,
  "keptId" INTEGER NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);

INSERT INTO "_DuplicateRecord" ("type", "id", "keptId", "createdAt", "updatedAt") VALUES
  ('order', 1252, 1254, '2026-04-16T19:51:56.261+00:00', '2026-04-16T19:51:56.356+00:00'),
  ('order', 1253, 1254, '2026-04-16T19:52:03.670+00:00', '2026-04-16T19:52:03.702+00:00'),
  ('order', 1273, 1274, '2026-05-24T20:02:06.638+00:00', '2026-05-24T20:02:06.677+00:00'),
  ('order', 1276, 1277, '2026-05-31T10:38:47.871+00:00', '2026-05-31T10:38:47.903+00:00'),
  ('order', 1291, 1292, '2026-06-28T08:58:05.887+00:00', '2026-06-28T08:58:05.919+00:00'),
  ('order', 1303, 1304, '2026-09-04T07:19:26.132+00:00', '2026-09-04T07:19:26.169+00:00'),
  ('order', 1321, 1322, '2026-10-08T04:12:40.003+00:00', '2026-10-08T04:12:40.034+00:00'),
  ('order', 1331, 1332, '2026-11-14T18:29:52.642+00:00', '2026-11-14T18:29:52.682+00:00'),
  -- one item was added to 1334 before its invoice was created
  ('order', 1333, 1334, '2026-11-15T12:05:37.866+00:00', '2026-11-15T12:05:37.893+00:00'),
  -- a price was corrected before the order was saved again as 1344
  ('order', 1343, 1344, '2026-11-30T11:51:30.223+00:00', '2026-11-30T11:51:30.278+00:00'),
  ('car', 362, 361, '2026-07-19T14:22:41.594+00:00', '2026-07-19T14:22:41.606+00:00'),
  ('car', 367, 368, '2026-10-09T19:11:51.830+00:00', '2026-10-09T19:11:51.842+00:00'),
  ('car', 372, 371, '2026-10-24T09:01:10.230+00:00', '2026-10-24T09:01:10.241+00:00'),
  ('car', 374, 373, '2026-11-14T18:22:32.557+00:00', '2026-11-14T18:22:32.568+00:00'),
  ('client', 252, 253, '2026-09-06T15:02:22.656+00:00', '2026-09-06T15:02:22.666+00:00'),
  ('client', 259, 258, '2026-10-23T07:59:01.289+00:00', '2026-10-23T07:59:01.299+00:00'),
  ('client', 260, 261, '2026-11-14T18:01:17.892+00:00', '2026-11-14T18:01:17.902+00:00');

-- Orders: keep only the rows of orders that can be removed
DELETE FROM "_DuplicateRecord"
WHERE "type" = 'order' AND (
  NOT EXISTS (
    SELECT 1 FROM "Order" o
    JOIN "Order" kept ON kept."id" = "_DuplicateRecord"."keptId" AND kept."carId" = o."carId" AND kept."clientId" = o."clientId"
    WHERE o."id" = "_DuplicateRecord"."id" AND o."createdAt" = "_DuplicateRecord"."createdAt" AND o."updatedAt" = "_DuplicateRecord"."updatedAt"
  )
  OR EXISTS (SELECT 1 FROM "Document" d WHERE d."orderId" = "_DuplicateRecord"."id")
);

-- The stock was reduced for every copy; add it back, as the app does when an order is deleted.
-- Rounded, because the stock is stored as a floating point number.
UPDATE "Article" SET
  "amount" = round("Article"."amount" + used."amount", 6),
  "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')
FROM (
  SELECT p."articleId", sum(p."amount") AS "amount"
  FROM "OrderPosition" p
  JOIN "_DuplicateRecord" r ON r."type" = 'order' AND r."id" = p."orderId"
  WHERE p."type" = 'item' AND p."articleId" IS NOT NULL AND p."amount" IS NOT NULL
  GROUP BY p."articleId"
) AS used
WHERE "Article"."id" = used."articleId" AND "Article"."amount" IS NOT NULL;

DELETE FROM "OrderPosition" WHERE "orderId" IN (SELECT "id" FROM "_DuplicateRecord" WHERE "type" = 'order');
DELETE FROM "Order" WHERE "id" IN (SELECT "id" FROM "_DuplicateRecord" WHERE "type" = 'order');

-- Cars and clients come after the orders, which may refer to them
DELETE FROM "Car"
WHERE EXISTS (
    SELECT 1 FROM "_DuplicateRecord" r
    JOIN "Car" kept ON kept."id" = r."keptId" AND kept."licensePlate" = "Car"."licensePlate"
    WHERE r."type" = 'car' AND r."id" = "Car"."id" AND r."createdAt" = "Car"."createdAt" AND r."updatedAt" = "Car"."updatedAt"
  )
  AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."carId" = "Car"."id");

DELETE FROM "Client"
WHERE EXISTS (
    SELECT 1 FROM "_DuplicateRecord" r
    JOIN "Client" kept ON kept."id" = r."keptId" AND kept."firstName" IS "Client"."firstName" AND kept."lastName" IS "Client"."lastName"
    WHERE r."type" = 'client' AND r."id" = "Client"."id" AND r."createdAt" = "Client"."createdAt" AND r."updatedAt" = "Client"."updatedAt"
  )
  AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."clientId" = "Client"."id")
  AND NOT EXISTS (SELECT 1 FROM "Car" c WHERE c."clientId" = "Client"."id");

DROP TABLE "_DuplicateRecord";
