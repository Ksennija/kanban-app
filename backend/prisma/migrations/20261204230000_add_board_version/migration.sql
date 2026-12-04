-- AlterTable: a counter raised by every save, so a save from an out-of-date copy of the board can be
-- refused. Boards that exist already start at version 1.
ALTER TABLE "Board" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
