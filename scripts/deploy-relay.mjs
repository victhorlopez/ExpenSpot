// Deploys apps-script/ to the live relay from this PC. See README "Deploying the relay".
//   npm run relay:login    sign clasp in (once)
//   npm run relay:deploy   test, show what changes, ask, then deploy
//   npm run relay:logout   remove the login from this PC
// .githooks/pre-push runs it too, when a push to main changes apps-script/.
//
// The Google login stays in clasp's own file in your user folder. clasp works in a
// temporary folder, so none of its files end up in the repo.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

// Run through npx at a fixed version: as a dependency it would add hundreds of packages.
const CLASP = '@google/clasp@3.4.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

class DeployError extends Error {}

/** Runs a fixed command line; a shell is needed because npm and npx are .cmd files on Windows. */
const run = (command, { cwd = ROOT, capture = false } = {}) => {
  const res = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (res.status !== 0) throw new DeployError(`Failed: ${command}`);
  return res.stdout;
};

const clasp = (args, options) => run(`npx --yes ${CLASP} ${args}`, options);

const readIds = () => {
  const file = path.join(ROOT, '.env.local');
  // Parsed, not loaded: the other keys in this file must not reach clasp's environment.
  const env = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  const id = (name) => {
    const value = env[name]?.trim();
    if (!value) throw new DeployError(`Set ${name} in .env.local first. See README "Deploying the relay".`);
    // Ids go into a shell command, so accept nothing but id characters.
    if (!/^[\w-]+$/.test(value)) throw new DeployError(`${name} in .env.local does not look like an id.`);
    return value;
  };
  return { scriptId: id('APPS_SCRIPT_ID'), deploymentId: id('VITE_COMDIRECT_SCRIPT_ID') };
};

/** A folder clasp can work in, with the script's files under src/. */
const claspProject = (dir, scriptId) => {
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(path.join(dir, '.clasp.json'), JSON.stringify({ scriptId, rootDir: 'src', scriptExtensions: ['.gs'] }));
  return dir;
};

const git = (...args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });

const sortKeys = (v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
    : v;

/** Same text for the same code, whatever line endings or manifest layout the online editor saved. */
const normalise = (name, text) =>
  name.endsWith('.json')
    ? `${JSON.stringify(sortKeys(JSON.parse(text)), null, 2)}\n`
    : `${text.replace(/\r\n/g, '\n').trimEnd()}\n`;

/** Writes apps-script/ into dir, as it is in a commit or, without one, in the working folder. */
const writeScript = (dir, commit) => {
  const source = path.join(ROOT, 'apps-script');
  const names = commit
    ? git('ls-tree', '--name-only', `${commit}:apps-script`).stdout.split('\n').filter(Boolean)
    : readdirSync(source);
  if (!names.length) throw new DeployError('There is no apps-script/ folder to deploy.');
  for (const name of names) {
    const text = commit ? git('show', `${commit}:apps-script/${name}`).stdout : readFileSync(path.join(source, name), 'utf8');
    writeFileSync(path.join(dir, name), normalise(name, text));
  }
};

const normaliseFolder = (dir) => {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    writeFileSync(file, normalise(name, readFileSync(file, 'utf8')));
  }
};

/** Whether two folders differ; prints how unless quiet. */
const differs = (cwd, from, to, { quiet = false } = {}) => {
  const res = spawnSync('git', ['-c', 'core.safecrlf=false', 'diff', '--no-index', '--', from, to], { cwd, stdio: quiet ? 'ignore' : 'inherit' });
  if (res.status !== 0 && res.status !== 1) throw new DeployError('Could not compare the live script with the repo.');
  return res.status === 1;
};

const confirm = async (question) => {
  if (!process.stdin.isTTY) throw new DeployError('Run this in a terminal: it asks before changing the live relay.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
};

/**
 * Deploys the working folder after asking, or, from the hook, the pushed commit
 * without asking: then the live code must be what was last pushed, so that an edit
 * made in the online editor is never overwritten unseen.
 */
const deploy = async (pushed) => {
  const { scriptId, deploymentId } = readIds();

  const tmp = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'expenspot-relay-')));
  try {
    const live = claspProject(path.join(tmp, 'live'), scriptId);
    const repo = claspProject(path.join(tmp, 'repo'), scriptId);
    writeScript(path.join(repo, 'src'), pushed?.commit);

    // Check the target before touching anything.
    const deployments = JSON.parse(clasp('list-deployments --json', { cwd: live, capture: true }));
    if (!deployments.some((d) => d.deploymentId === deploymentId))
      throw new DeployError('VITE_COMDIRECT_SCRIPT_ID is not a deployment of the APPS_SCRIPT_ID script.');

    clasp('pull', { cwd: live });
    normaliseFolder(path.join(live, 'src'));
    console.log('\nChanges to the script (- in the online editor now, + in this repo):\n');
    const changed = differs(tmp, 'live/src', 'repo/src');
    if (!changed) console.log('None: the online editor already has this code.');

    if (pushed) {
      mkdirSync(path.join(tmp, 'previous'));
      if (changed) {
        writeScript(path.join(tmp, 'previous'), pushed.previous);
        if (differs(tmp, 'live/src', 'previous', { quiet: true }))
          throw new DeployError(
            'The live script is not the version you last pushed, so it was left alone.\nCheck the changes above, then run: npm run relay:deploy',
          );
      }
    } else if (!(await confirm('\nReplace the script with this repo and deploy it?'))) {
      console.log('Nothing was changed.');
      return;
    }

    clasp('push --force', { cwd: repo });
    try {
      clasp(`update-deployment ${deploymentId}`, { cwd: repo });
    } catch (e) {
      console.error('\nThe code was uploaded but not deployed: the app still uses the previous version.');
      throw e;
    }
    console.log('\nRelay deployed. Its id is unchanged, so the app needs no rebuild.');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
};

/** Git passes one "<local ref> <local sha> <remote ref> <remote sha>" line per pushed ref. */
const prePush = async () => {
  for (const line of readFileSync(0, 'utf8').split('\n')) {
    const [, commit, remoteRef, previous] = line.trim().split(' ');
    if (remoteRef !== 'refs/heads/main' || /^0+$/.test(commit)) continue;
    // Not a plain update of main: git will reject it, or it is a first or forced push.
    if (git('merge-base', '--is-ancestor', previous, commit).status !== 0) {
      console.log('Relay not deployed: this push does not simply add to main. If needed, run: npm run relay:deploy');
      continue;
    }
    if (git('diff', '--quiet', previous, commit, '--', 'apps-script').status === 0) continue;
    console.log('apps-script/ changed: deploying the relay before pushing.');
    try {
      await deploy({ commit, previous });
    } catch (e) {
      if (e instanceof DeployError) e.message += '\nNothing was pushed. To push without deploying: git push --no-verify';
      throw e;
    }
  }
};

try {
  const command = process.argv[2];
  if (command === 'login') clasp('login');
  else if (command === 'logout') clasp('logout');
  else if (command === 'pre-push') await prePush();
  else if (command === undefined) {
    run('npm test');
    await deploy();
  } else throw new DeployError(`Unknown command: ${command}`);
} catch (e) {
  if (!(e instanceof DeployError)) throw e;
  console.error(`\n${e.message}`);
  process.exitCode = 1;
}
