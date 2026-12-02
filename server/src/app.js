import cookieParser from "cookie-parser";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import helmet from "helmet";
import { config } from "./config.js";
import { HttpError } from "./lib/http.js";
import { loadUser, requireRole } from "./middleware/auth.js";
import adminRoutes from "./routes/admin.js";
import advisorRoutes from "./routes/advisor.js";
import authRoutes from "./routes/auth.js";
import publicRoutes from "./routes/public.js";
import studentRoutes from "./routes/student.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "https://images.unsplash.com"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  if (config.isProduction) app.set("trust proxy", 1); // correct client IPs for rate limiting behind a host's proxy
  app.use(express.json({ limit: "200kb" }));
  if (config.isProduction) {
    // One line per API call: enough to trace problems without logging personal data.
    app.use("/api", (req, res, next) => {
      const started = Date.now();
      res.on("finish", () => console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms`));
      next();
    });
  }
  app.use(cookieParser());
  app.use(loadUser);

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api/public", publicRoutes);
  app.use("/api/student/advisor", requireRole("student"), advisorRoutes);
  app.use("/api/student", requireRole("student"), studentRoutes);
  app.use("/api/admin", requireRole("admin"), adminRoutes);
  app.use("/api", (_req, _res, next) => next(new HttpError(404, "Endpoint not found.")));

  // In production the API also serves the built React app.
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(config.clientDist, "index.html")));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      message: status >= 500 ? "Something went wrong on our side. Please try again." : err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  });
  return app;
}
