-- SSN digits are no longer collected at sign-up. The background check vendor will collect the full SSN itself.
ALTER TABLE "professional_profiles" DROP COLUMN "ssnLastFourEncrypted";
