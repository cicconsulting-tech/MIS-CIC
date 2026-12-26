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

test("D1: blokir target cloud dan operasi tanpa mode lokal eksplisit", () => {
  const denied = [
    "wrangler d1 list",
    "wrangler d1 info TEST_DB",
    "wrangler d1 time-travel info TEST_DB --local",
    "wrangler d1 migrations list TEST_DB --env development",
    "wrangler d1 execute TEST_DB --local=false --command SELECT",
    "wrangler d1 execute TEST_DB --local false --command SELECT",
    "wrangler d1 execute TEST_DB --local --no-local",
    "wrangler d1 execute TEST_DB --local --remote=true",
    "wrangler d1 execute TEST_DB --local --preview",
    "wrangler d1 execute TEST_DB --command --remote",
    "npx wrangler@4.173.1 d1 execute TEST_DB --remote --command SELECT",
    "npm exec -- wrangler --env development d1 info TEST_DB",
    "npm exec --package wrangler -- wrangler d1 info TEST_DB",
    "pnpm dlx wrangler@latest d1 export TEST_DB --output test.sql",
    'node "./node_modules/wrangler/bin/wrangler.js" d1 info TEST_DB',
    '& ".\\node_modules\\.bin\\wrangler.ps1" d1 list',
    'pwsh -NoProfile -Command "pnpm exec wrangler d1 info TEST_DB"',
    'bash -lc "cd /tmp && npx wrangler@latest d1 list"',
    'cmd.exe /d /c "wrangler.cmd d1 list"',
  ];
  for (const command of denied)
    assert.match(commandProblem(command, FEATURE) ?? "", /Wrangler/, command);
});

test("D1: tetap izinkan operasi lokal yang eksplisit dan bantuan", () => {
  const local = [
    'pnpm exec wrangler --config "config test.jsonc" d1 execute TEST_DB --command "SELECT 1;" --local',
    'wrangler d1 execute TEST_DB --local --command "SELECT 1 /* --remote */"',
    "wrangler d1 export TEST_DB --local --output data.sql",
    "npm exec --package wrangler -- wrangler d1 migrations list TEST_DB --local",
    "npx wrangler@4.173.1 d1 migrations list TEST_DB --local=true",
    "wrangler d1 migrations create TEST_DB contoh",
    "wrangler d1 info --help",
    'pwsh -Command "pnpm exec wrangler d1 migrations apply TEST_DB --local"',
    "pnpm db:prepare:local",
  ];
  for (const command of local) assert.equal(commandProblem(command, FEATURE), null, command);
});

const wrapperCases = [
  ["npm call dengan kutip tunggal", "npm exec --call 'wrangler d1 list'", true],
  ["npm call dengan nilai sebaris", 'npm.cmd exec --call="wrangler d1 info TEST_DB"', true],
  ["npm call dengan flag singkat", 'npm exec -c "wrangler d1 export TEST_DB"', true],
  [
    "npm call menjaga tanda kutip yang bertingkat",
    'npm exec --call \'"./node_modules/.bin/wrangler" d1 execute TEST_DB --local --command "SELECT 1;"\'',
    false,
  ],
  [
    "npm call menolak flag yang bertentangan",
    'npm exec --call "wrangler d1 execute TEST_DB --local --remote=true"',
    true,
  ],
  [
    "Start-Process dengan array literal",
    "Start-Process -FilePath wrangler -ArgumentList 'd1','list'",
    true,
  ],
  [
    "Start-Process dengan path dan argumen berpetik",
    'Start-Process -FilePath ".\\folder dengan spasi\\wrangler.cmd" -ArgumentList "d1 info TEST_DB" -Wait',
    true,
  ],
  [
    "Start-Process lokal dengan SQL berpetik",
    "Start-Process wrangler -ArgumentList 'd1 execute TEST_DB --local --command \"SELECT 1;\"'",
    false,
  ],
  [
    "Start-Process menolak flag yang bertentangan",
    'Start-Process wrangler -ArgumentList "d1","execute","TEST_DB","--local","--remote"',
    true,
  ],
  [
    "Start-Process dengan deklarasi array PowerShell",
    "Start-Process -FilePath wrangler -ArgumentList @('d1', 'list') -Wait",
    true,
  ],
  [
    "Start-Process lokal dengan deklarasi array PowerShell",
    "Start-Process wrangler -ArgumentList @('d1', 'migrations', 'list', 'TEST_DB', '--local')",
    false,
  ],
  ["echo memakai argumen biasa", "echo wrangler d1 list", false],
  ["printf mencetak flag remote", "printf '%s' wrangler d1 execute TEST_DB --remote", false],
  ["Write-Output mencetak wrapper", "Write-Output npm exec --call 'wrangler d1 list'", false],
  ["echo di dalam shell", 'pwsh -Command "echo wrangler d1 list"', false],
  ["echo tidak menyembunyikan perintah berikutnya", "echo wrangler; wrangler d1 list", true],
];
for (const [scenario, command, denied] of wrapperCases) {
  test(scenario, () => {
    const problem = commandProblem(command, FEATURE);
    if (denied) assert.match(problem ?? "", /Wrangler/);
    else assert.equal(problem, null);
  });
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
