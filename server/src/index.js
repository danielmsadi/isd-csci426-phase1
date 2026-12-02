import { createApp } from "./app.js";
import { config } from "./config.js";
import { one } from "./db/index.js";

if (!one("SELECT 1 FROM users LIMIT 1")) {
  console.warn("⚠  The database is empty. Run `npm run seed` first.");
}

createApp().listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port}`);
  console.log(config.anthropicKey ? "AI advisor: Claude enabled" : "AI advisor: rules mode (set ANTHROPIC_API_KEY to enable Claude)");
});
