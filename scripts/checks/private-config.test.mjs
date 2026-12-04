import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkPrivateConfig, privateConfigPath, privateValues } from "../check-private-config.mjs";

test("private operator files stay out of the index", () => {
  assert.deepEqual(checkPrivateConfig(process.cwd()), []);
});

test("private configuration filenames include nested env and Cloudflare credentials", () => {
  assert.equal(privateConfigPath("infra/.env.production"), true);
  assert.equal(privateConfigPath(".cloudflared/tunnel.json"), true);
  assert.equal(privateConfigPath(".secrets/oidc.json"), true);
  assert.equal(privateConfigPath("infra/.env.images.example"), false);
});

test("configured secrets include multiline key material but omit ordinary settings", () => {
  assert.deepEqual(
    privateValues({
      OIDC_CLIENT_SECRET: "fake-private-client-value",
      PRIVATE_KEY: "fake-private-line-one\nfake-private-line-two",
      WEB_ORIGIN: "https://app.example.com",
      SIGNUPS_ENABLED: "false",
    }),
    ["fake-private-client-value", "fake-private-line-one", "fake-private-line-two"],
  );
});

test("the guard reads staged content rather than a later sanitized working copy", () => {
  const root = mkdtempSync(path.join(tmpdir(), "rakazo-private-config-"));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    writeFileSync(path.join(root, ".env"), "OIDC_CLIENT_SECRET=fake-private-test-value\n");
    writeFileSync(path.join(root, "guide.md"), "fake-private-test-value\n");
    execFileSync("git", ["add", "guide.md"], { cwd: root });
    writeFileSync(path.join(root, "guide.md"), "replace-with-client-secret\n");
    assert.deepEqual(checkPrivateConfig(root), ["Configured private value in index: guide.md"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
