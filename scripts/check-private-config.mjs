import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

export function privateConfigPath(file) {
  const parts = file.replaceAll("\\", "/").split("/");
  const name = parts.at(-1);
  return (
    parts.some((part) => [".cloudflared", ".secrets"].includes(part)) ||
    ((name === ".env" || name.startsWith(".env.")) && !name.endsWith(".example"))
  );
}

export function privateValues(env) {
  return [
    ...new Set(
      Object.entries(env)
        .filter(([key]) =>
          /SECRET|TOKEN|PASSWORD|KEY|OIDC_ISSUER|OIDC_CLIENT_ID|SIGNUP_ALLOWLIST/.test(key),
        )
        .flatMap(([, value]) => value.split(/\r?\n/))
        .filter((value) => value.length >= 12),
    ),
  ];
}

export function checkPrivateConfig(root, history = false, revision = "HEAD") {
  const git = (args, input) => {
    const result = spawnSync("git", args, {
      cwd: root,
      input,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error || (result.status !== 0 && !(args[0] === "grep" && result.status === 1))) {
      throw new Error("Private configuration check could not read Git. Nothing was approved.");
    }
    return result.stdout;
  };
  const failures = new Set();
  const paths = git(["ls-files", "-z"]).split("\0").filter(Boolean);
  for (const file of paths)
    if (privateConfigPath(file)) failures.add(`Private configuration file: ${file}`);
  const envPath = path.join(root, ".env");
  const values = existsSync(envPath) ? privateValues(parseEnv(readFileSync(envPath, "utf8"))) : [];
  if (values.length) {
    const patterns = `${values.join("\n")}\n`;
    const staged = git(["grep", "--cached", "-I", "-l", "-F", "-f", "-", "--"], patterns);
    for (const file of staged.trim().split("\n").filter(Boolean))
      failures.add(`Configured private value in index: ${file}`);
  }
  if (history) {
    const revisions = git(["rev-list", revision, "--not", "--remotes"])
      .trim()
      .split("\n")
      .filter(Boolean);
    for (const revision of revisions) {
      const files = git(["ls-tree", "-r", "--name-only", "-z", revision])
        .split("\0")
        .filter(Boolean);
      for (const file of files)
        if (privateConfigPath(file))
          failures.add(`Private configuration file in unpushed history: ${revision}:${file}`);
      if (values.length) {
        const matches = git(
          ["grep", "-I", "-l", "-F", "-f", "-", revision, "--"],
          `${values.join("\n")}\n`,
        );
        for (const file of matches.trim().split("\n").filter(Boolean))
          failures.add(`Configured private value in unpushed history: ${file}`);
      }
    }
  }
  return [...failures];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const historyIndex = process.argv.indexOf("--history");
    const failures = checkPrivateConfig(
      root,
      historyIndex !== -1,
      process.argv[historyIndex + 1] || "HEAD",
    );
    if (failures.length) {
      console.error(failures.join("\n"));
      console.error(
        "Blocked. Remove private data from Git; never bypass this check to publish credentials.",
      );
      process.exitCode = 1;
    } else {
      console.log("Private configuration check passed. Secret values were not printed.");
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
