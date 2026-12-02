import { createApp } from "./app.js";
import { config } from "./config.js";
import { adminExists, ensureCatalog } from "./db/setup.js";

ensureCatalog();
if (!adminExists()) {
  console.log("No administrator yet: open the website's /setup page to create the first account.");
}

createApp().listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port}`);
  console.log(config.anthropicKey ? "AI advisor: Claude enabled" : "AI advisor: built-in rules (set ANTHROPIC_API_KEY to enable Claude)");
});
