import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The browser tests use their own ports and the *_test database, never the development data.
const root = path.resolve(import.meta.dirname, "..");
process.loadEnvFile(path.join(root, ".env"));
const database = process.env.TEST_DATABASE_URL;
const migrations = process.env.TEST_MIGRATION_DATABASE_URL;
if (!database?.endsWith("_test") || !migrations?.endsWith("_test")) {
  throw new Error("Set TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL to a *_test database.");
}
const WEB = "http://localhost:3010";
const API = "http://127.0.0.1:8010";
const python = process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: WEB,
    // The installed Chrome, so no browser has to be downloaded.
    channel: "chrome",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
  },
  webServer: [
    {
      command: `${python} -m alembic upgrade head && ${python} -m uvicorn app.main:app --port 8010`,
      cwd: path.join(root, "api"),
      url: `${API}/api/v1/health`,
      env: {
        APP_ENV: "test",
        WEB_URL: WEB,
        DATABASE_URL: database,
        MIGRATION_DATABASE_URL: migrations,
        // Nothing listens here, so rate limits are counted in memory and start fresh.
        REDIS_URL: "redis://127.0.0.1:1/0",
        EMAIL_PROVIDER: "file",
        OIDC_ISSUER_URL: "",
        OIDC_CLIENT_ID: "",
        STORAGE_LOCAL_PATH: ".data/e2e-uploads",
        LOG_LEVEL: "WARNING",
      },
    },
    {
      command: "npm run build && npx next start -H localhost -p 3010",
      url: `${WEB}/login`,
      timeout: 300_000,
      env: {
        API_URL: API,
        AUTH_URL: WEB,
        AUTH_SECRET: "browser-test-secret-that-is-long-enough",
        OIDC_ISSUER_URL: "",
        OIDC_CLIENT_ID: "",
      },
    },
  ],
});
