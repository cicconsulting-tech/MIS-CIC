import assert from "node:assert/strict";
import { test } from "node:test";
import {
  commandProblem,
  isWorkBranch,
  ownerAreas,
  pullRequestProblems,
  pushProblems,
} from "./branch-rules.mjs";

const FEATURE = "feature/data-konsultan";
const NONE = "0".repeat(40);

test("nama branch", () => {
  for (const name of [FEATURE, "fix/login", "feature/tahap-2"]) assert.ok(isWorkBranch(name), name);
  for (const name of ["main", "data-konsultan", "feature/", "feature/Data Baru", "feature/a--b"]) {
    assert.ok(!isWorkBranch(name), name);
  }
});

const allowed = [
  "git status && git diff",
  "git fetch origin",
  "git switch development && git pull --ff-only",
  `git switch --create ${FEATURE} origin/development`,
  `git checkout -b ${FEATURE} origin/development`,
  "git branch --show-current",
  "git branch",
  'git commit -m "feat: jangan push --force ke main"',
  'git commit -am "feat: tambah nama"',
  "git merge origin/development",
  `git push --set-upstream origin ${FEATURE}`,
  "git push -u origin HEAD",
  "git push",
  "git log main..development",
  `gh pr create --base development --title "x"`,
  "gh pr view",
  "pnpm --filter @cic/api exec wrangler d1 migrations apply DB --local",
  "echo git",
];
for (const command of allowed) {
  test(`boleh: ${command}`, () => assert.equal(commandProblem(command, FEATURE), null));
}

const blocked = [
  "git push origin main",
  "git push origin development",
  "git push origin HEAD:development",
  `git push origin ${FEATURE}:refs/heads/main`,
  "pnpm check && git push origin main",
  "git -C . push origin main",
  "git push --force",
  "git push -uf origin HEAD",
  "git push --force-with-lease=x origin HEAD",
  `git push origin +${FEATURE}`,
  "git push origin --delete development",
  "git push origin :main",
  "git push --no-verify",
  "git commit --no-verify -m x",
  "git commit -nm x",
  "LEFTHOOK=0 git push",
  "git config core.hooksPath /dev/null",
  "git -c core.hooksPath=/dev/null push",
  "git switch -c feature/baru",
  "git switch -c feature/baru main",
  "git checkout -b coba origin/development",
  "git branch feature/baru",
  "gh pr merge 3 --squash",
  "gh api -X PUT repos/a/b/pulls/3/merge",
  "gh pr create --base main",
  "gh pr create --title x",
  "pnpm --filter @cic/api exec wrangler deploy",
  "npx wrangler d1 execute DB --remote --command x",
];
for (const command of blocked) {
  test(`ditolak: ${command}`, () => assert.ok(commandProblem(command, FEATURE)));
}

// TD-24. Yang tidak dikenali ditolak; hanya yang lokal atau membaca metrik yang boleh.
const cloudAllowed = [
  "wrangler --version",
  "npx --no-install wrangler whoami",
  "npx wrangler types && tsc",
  "pnpm --filter @cic/api exec wrangler dev",
  "pnpm --filter @cic/api exec wrangler d1 execute DB --local --file ../../database/seeds/local.sql",
  'npx wrangler d1 execute DB --local --command "SELECT 1"',
  "npx wrangler d1 migrations apply DB \\\n  --local",
  "timeout 40 npx wrangler d1 insights core-isec-dev --timePeriod 1d --json",
  'npx wrangler d1 info core-isec-dev --config "$CONFIG"',
  "npx wrangler d1 migrations list DB --local=true",
  "grep -rn wrangler docs",
  "ls node_modules/.bin/wrangler",
  "git log --oneline -- apps/api/wrangler.jsonc",
  'git commit -m "docs: jelaskan wrangler d1 execute --remote"',
  'gh pr create --base development --title "fix: pagar wrangler deploy"',
  "curl -s https://developers.cloudflare.com/d1/",
];
for (const command of cloudAllowed) {
  test(`Cloudflare boleh: ${command}`, () => assert.equal(commandProblem(command, FEATURE), null));
}

const cloudBlocked = [
  // Bentuk yang lolos pada 26 Desember 2026: opsi dan perintahnya datang lewat fungsi pembungkus.
  'w(){ n=$1; shift; timeout 55 npx --no-install wrangler "$@" --config "$C"; }\nw a d1 execute DB --env development --remote --json --command "SELECT 1" &',
  'w(){ npx wrangler "$@"; }',
  "jalankan d1 execute DB --remote",
  "npx wrangler $PERINTAH",
  "npx wrangler d1 $PERINTAH",
  "npx wrangler d1 execute DB --local $OPSI",
  "npx wrangler @opsi",
  "npx wrangler %*",
  "W=wrangler; $W deploy",
  "W='npx wrangler'; $W deploy",
  '$w = "wrangler"; & $w deploy',
  "alias w=wrangler",
  "Set-Alias w wrangler",
  'bash -c "npx wrangler deploy"',
  "bash -lc 'npx wrangler d1 execute DB --remote'",
  'powershell -Command "npx wrangler deploy"',
  'eval "wrangler deploy"',
  'echo "$(npx wrangler d1 execute DB --remote)"',
  "echo `npx wrangler deploy`",
  "npx wrangler d1 execute DB \\\n  --remote --command x",
  "npx wrangler d1 execute DB `\n  --remote --command x",
  "npx wrangler@4 deploy",
  "npx wrangler@latest d1 execute DB --remote",
  "node node_modules/wrangler/bin/wrangler.js deploy",
  '& "C:\\tools\\wrangler.cmd" deploy',
  "npx wrangler d1 execute DB --remote=true",
  "npx wrangler d1 execute DB --local --remote",
  "npx wrangler d1 execute DB --local=false",
  "npx wrangler d1 execute DB --local false --command x",
  "npx wrangler d1 execute DB --command x",
  "npx wrangler d1 migrations apply DB",
  "npx wrangler --config wrangler.jsonc d1 migrations apply DB --env production",
  "npx wrangler d1 time-travel restore DB --bookmark x",
  "npx wrangler d1 time-travel info DB",
  "npx wrangler d1 export DB --output x.sql",
  "npx wrangler d1 delete DB",
  "npx wrangler dev --remote",
  "npx wrangler publish",
  "npx wrangler rollback",
  "npx wrangler secret put X",
  "npx cf d1 list",
  "curl -X POST https://api.cloudflare.com/client/v4/accounts/x/d1/database/y/query",
  "echo don't; npx wrangler deploy",
];
for (const command of cloudBlocked) {
  test(`Cloudflare ditolak: ${command}`, () => assert.ok(commandProblem(command, FEATURE)));
}

test("branch utama hanya untuk membaca", () => {
  assert.ok(commandProblem("git push", "development"));
  assert.ok(commandProblem("git commit -m x", "main"));
  assert.ok(commandProblem("git merge feature/x", "development"));
  assert.equal(commandProblem("git merge --ff-only origin/development", "development"), null);
});

test("push dari terminal", () => {
  const push = (ref, local = "a", remote = NONE, ancestor = true) =>
    pushProblems([`refs/heads/x ${local} refs/heads/${ref} ${remote}`], () => ancestor).length;
  assert.equal(push(FEATURE), 0);
  assert.equal(push(FEATURE, "b", "a", true), 0);
  assert.equal(push(FEATURE, "b", "a", false), 1);
  assert.equal(push("main"), 1);
  assert.equal(push("development", NONE, "a"), 1);
  assert.equal(push("coba-coba"), 1);
  assert.equal(pushProblems(["refs/tags/v1 a refs/tags/v1 b", ""], () => false).length, 0);
});

test("Pull Request", () => {
  const check = (base, head, changes = []) => pullRequestProblems({ base, head, changes }).length;
  assert.equal(check("development", FEATURE), 0);
  assert.equal(check("development", "dependabot/npm/hono"), 0);
  assert.equal(check("main", "development"), 0);
  assert.equal(check("main", "fix/login"), 0);
  assert.equal(check("main", FEATURE), 1);
  assert.equal(check("development", "coba"), 1);
  assert.equal(check("feature/lain", FEATURE), 1);
  const migration = (status) => [{ status, path: "database/migrations/0002_x.sql" }];
  assert.equal(check("development", FEATURE, migration("A")), 0);
  assert.equal(check("development", FEATURE, migration("M")), 1);
});

test("area yang perlu perhatian pemilik", () => {
  const areas = (path) => ownerAreas([{ status: "M", path }]);
  assert.deepEqual(areas("apps/web/src/features/klien/Page.tsx"), []);
  assert.deepEqual(areas("apps/web/package.json"), ["dependency"]);
  assert.deepEqual(areas("apps/api/src/platform/http/validate.ts"), ["fondasi API"]);
});
