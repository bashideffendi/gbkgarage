// Diimpor pertama oleh skrip tsx (seed, clear-sample) supaya .env termuat sebelum lib/db dibaca.
try {
  process.loadEnvFile();
} catch {
  // Di Railway variabel datang dari environment, bukan file.
}
