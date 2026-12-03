import cookieParser from "cookie-parser";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import helmet from "helmet";
import { config } from "./config.js";
import { HttpError } from "./lib/http.js";
import { loadUser, requireRole } from "./middleware/auth.js";
import adminRoutes from "./routes/admin.js";
import applicantRoutes from "./routes/applicant.js";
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
      // Let the GitHub Pages website read API responses.
      crossOriginResourcePolicy: { policy: config.corsOrigins.length ? "cross-origin" : "same-origin" },
    }),
  );
  if (config.isProduction) app.set("trust proxy", 1); // correct client IPs for rate limiting behind a host's proxy
  // The website may be served from another address (GitHub Pages) than the API (Render).
  app.use("/api", (req, res, next) => {
    const origin = req.get("origin");
    if (origin && config.corsOrigins.includes(origin)) {
      res.set({
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        Vary: "Origin",
      });
      if (req.method === "OPTIONS") return res.status(204).end();
    }
    next();
  });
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
  // Role-based access control: each portal is open to one role only.
  app.use("/api/applicant", requireRole("applicant", "student"), applicantRoutes);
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
    // Database rule violations become clear 4xx answers instead of server errors.
    const pg = PG_ERRORS[err.code];
    if (pg) [err.status, err.message] = pg;
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      message: status >= 500 ? "Something went wrong on our side. Please try again." : err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  });
  return app;
}

const PG_ERRORS = {
  "22P02": [400, "One of the values has the wrong format."],
  "22007": [400, "One of the dates is not valid."],
  "22008": [400, "One of the dates is not valid."],
  "23505": [409, "This record already exists."],
  "23503": [409, "This record is linked to other records, so the change is not allowed."],
  "23514": [400, "One of the values is not allowed."],
};
