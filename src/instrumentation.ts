export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runSeeders } = await import("./lib/seed");
    try {
      await runSeeders();
    } catch (err) {
      // A DB hiccup at boot must not take down the whole app — routes that
      // don't touch the database (or a retried request once the DB is back)
      // should still work.
      console.error("Seeding failed at startup:", err);
    }

    // Run-once data migrations (lib/migrations), after seeding so they also
    // apply to a freshly seeded database. Same rule: never crash the app; a
    // failed migration is retried on the next boot. Not awaited: a slow one
    // (e.g. re-encoding every stored image) mustn't keep the app from
    // answering after a deploy — migrations are written to be safe next to
    // live requests.
    const { runMigrations } = await import("./lib/migrations");
    void runMigrations().catch((err) => {
      console.error("Migrations failed at startup:", err);
    });
  }
}
