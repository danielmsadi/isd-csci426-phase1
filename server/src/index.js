import { createApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db/index.js";
import { adminExists, ensureCatalog } from "./db/setup.js";
import { aiEnabled } from "./services/advisor.js";

await ensureCatalog();
if (!(await adminExists())) {
  console.log("No administrator yet: open the website's /setup page to create the first account.");
}

const server = createApp().listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port} (database: ${db.kind === "postgres" ? "PostgreSQL server" : "embedded PostgreSQL"})`);
  console.log(aiEnabled() ? `AI advisor: ${config.advisorModel}` : "AI advisor: built-in rules (set OPENROUTER_API_KEY or ANTHROPIC_API_KEY to enable AI)");
});

// Finish in-flight requests and close the database cleanly when the host stops the app.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
