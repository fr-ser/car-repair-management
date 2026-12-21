-- CreateTable
CREATE TABLE "LastPageLoad" (
    "userName" TEXT NOT NULL PRIMARY KEY,
    "deviceType" TEXT,
    "os" TEXT,
    "browser" TEXT,
    "screenWidth" INTEGER NOT NULL,
    "screenHeight" INTEGER NOT NULL,
    "windowWidth" INTEGER NOT NULL,
    "windowHeight" INTEGER NOT NULL,
    "pixelRatio" REAL NOT NULL,
    "touchPoints" INTEGER NOT NULL,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

