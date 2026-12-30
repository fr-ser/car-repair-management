-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_OAuthGrant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userName" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "canWrite" BOOLEAN NOT NULL DEFAULT false,
    "credentialsHash" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "previousRefreshTokenHash" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "refreshedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_OAuthGrant" ("clientId", "clientName", "createdAt", "credentialsHash", "expiresAt", "id", "lastUsedAt", "previousRefreshTokenHash", "refreshTokenHash", "refreshedAt", "updatedAt", "userName") SELECT "clientId", "clientName", "createdAt", "credentialsHash", "expiresAt", "id", "lastUsedAt", "previousRefreshTokenHash", "refreshTokenHash", "refreshedAt", "updatedAt", "userName" FROM "OAuthGrant";
DROP TABLE "OAuthGrant";
ALTER TABLE "new_OAuthGrant" RENAME TO "OAuthGrant";
CREATE UNIQUE INDEX "OAuthGrant_refreshTokenHash_key" ON "OAuthGrant"("refreshTokenHash");
CREATE UNIQUE INDEX "OAuthGrant_previousRefreshTokenHash_key" ON "OAuthGrant"("previousRefreshTokenHash");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
