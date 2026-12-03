-- CreateTable
CREATE TABLE "Board" (
    "userId" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Board_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "Board" ADD CONSTRAINT "Board_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security on, with no policies, as for the other tables (see lock_down_data_api): the
-- backend connects as the table owner, so it is not affected, and no other role sees any row.
ALTER TABLE "Board" ENABLE ROW LEVEL SECURITY;
