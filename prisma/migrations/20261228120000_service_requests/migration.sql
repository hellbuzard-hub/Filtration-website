-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('NEW', 'ANSWERED', 'CLOSED');

-- CreateEnum
CREATE TYPE "FacilityType" AS ENUM ('HOME', 'SHORT_TERM_RENTAL', 'HOTEL', 'RESTAURANT', 'EVENT_VENUE', 'APARTMENTS', 'OFFICE', 'PLANT', 'OTHER');

-- CreateEnum
CREATE TYPE "FlowUnit" AS ENUM ('CFM', 'GPM');

-- CreateEnum
CREATE TYPE "ResponseLevel" AS ENUM ('SCHEDULED', 'NEXT_BUSINESS_DAY', 'WITHIN_24_HOURS', 'WITHIN_4_HOURS');

-- CreateTable
CREATE TABLE "ServiceRequest" (
    "id" TEXT NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "organization" TEXT,
    "facilityType" "FacilityType" NOT NULL,
    "postalCode" VARCHAR(10) NOT NULL,
    "squareFeet" INTEGER,
    "flowRate" DECIMAL(9,2),
    "flowUnit" "FlowUnit",
    "filterCount" INTEGER,
    "services" TEXT[],
    "responseLevel" "ResponseLevel" NOT NULL,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ServiceRequest_status_createdAt_idx" ON "ServiceRequest"("status", "createdAt");
