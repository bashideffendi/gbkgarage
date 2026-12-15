-- Login pakai username (plugin username Better Auth). Email tetap ada untuk akun yang sudah dibuat.
ALTER TABLE "user" ADD COLUMN "username" TEXT;
ALTER TABLE "user" ADD COLUMN "displayUsername" TEXT;
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");

-- Akun demo prototipe (D117): username "admin", kata sandi "admin", peran OWNER, tanpa paksa ganti kata sandi.
-- Hanya untuk demo ke klien. Wajib dihapus atau diganti kata sandinya sebelum data asli masuk.
-- Idempoten: tidak dibuat kalau username "admin" atau email demonya sudah ada.
INSERT INTO "user" ("id", "name", "email", "username", "displayUsername", "emailVerified", "role", "active", "mustChangePassword", "createdAt", "updatedAt")
SELECT 'usr_demo_admin', 'Admin', 'admin@gbkgarage.local', 'admin', 'admin', true, 'OWNER'::"Role", true, false, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "user" WHERE "username" = 'admin' OR "email" = 'admin@gbkgarage.local');

INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
SELECT 'usr_demo_admin_cred', 'usr_demo_admin', 'credential', 'usr_demo_admin',
       'd5dbdb217c69db9d4284ea28cd04fd8a:f530c9087255ac2863483ae0d83f996fb095cb3072c04ff790ce6bc5d88f461ccd33dea34f4e36d76dcd7b5d5313303c69e295ce078a6359b80459528ec9ee85',
       NOW(), NOW()
WHERE EXISTS (SELECT 1 FROM "user" WHERE "id" = 'usr_demo_admin')
  AND NOT EXISTS (SELECT 1 FROM "account" WHERE "userId" = 'usr_demo_admin' AND "providerId" = 'credential');
