// Deploys apps-script/ to the live relay from this PC. See README "Deploying the relay".
//   npm run relay:create   the first time: make the script, deploy it and save its ids in .env.local
//   npm run relay:deploy   test, sign in, show what changes, ask, then deploy
// .githooks/pre-push runs it too, when a push to main changes apps-script/.
//
// Every deploy signs in to Google in the browser and cancels that access when it ends.
// clasp works in a temporary folder, so neither the login nor its files are kept.
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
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
// All a deploy needs. clasp's default login also covers Google Cloud and Drive.
const SCOPES = [
  'https://www.googleapis.com/auth/script.projects',
  'https://www.googleapis.com/auth/script.deployments',
];
const SIGN_IN_MINUTES = 3;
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

const claspCommand = (args) => `npx --yes ${CLASP} ${args}`;
const clasp = (args, options) => run(claspCommand(args), options);

/** Ends a command and everything it started: the shell alone would leave clasp waiting for the sign-in. */
const killTree = (child) => {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-child.pid, 'SIGKILL');
};

/** Opens the browser to sign in, asking only for SCOPES; gives up after a few minutes. */
const signIn = (tmp, account = 'that owns the relay') => {
  const cwd = claspProject(path.join(tmp, 'login'), 'login');
  // clasp takes the permissions to ask for from the project's manifest.
  writeFileSync(path.join(cwd, 'src', 'appsscript.json'), JSON.stringify({ oauthScopes: SCOPES }));
  console.log(`\nSign in with the Google account ${account} (within ${SIGN_IN_MINUTES} minutes).`);
  return new Promise((resolve, reject) => {
    const child = spawn(claspCommand('login --use-project-scopes'), {
      cwd,
      shell: true,
      stdio: ['ignore', 'inherit', 'inherit'],
      detached: process.platform !== 'win32',
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, SIGN_IN_MINUTES * 60_000);
    child.on('error', reject);
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new DeployError(timedOut ? 'Nobody signed in, so the relay was not deployed.' : 'The Google sign-in did not finish.'));
    });
  });
};

/** Cancels the access at Google; deleting the file alone would leave it valid. */
const signOut = async (authFile) => {
  if (!existsSync(authFile)) return;
  try {
    const { refresh_token, access_token } = JSON.parse(readFileSync(authFile, 'utf8')).tokens.default;
    const res = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      body: new URLSearchParams({ token: refresh_token ?? access_token }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    console.log('Signed out: the access was cancelled at Google.');
  } catch (e) {
    console.error(
      `\nCould not cancel the Google access (${e.message}).\nRemove clasp yourself at https://myaccount.google.com/connections`,
    );
  }
};

const ENV_FILE = path.join(ROOT, '.env.local');

/** The relay's ids in .env.local; undefined for one that is not set. */
const savedIds = () => {
  // Parsed, not loaded: the other keys in this file must not reach clasp's environment.
  const env = existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {};
  const id = (name) => {
    const value = env[name]?.trim();
    return value ? checkId(value, `${name} in .env.local`) : undefined;
  };
  return { scriptId: id('APPS_SCRIPT_ID'), deploymentId: id('VITE_COMDIRECT_SCRIPT_ID') };
};

/** Ids go into a shell command, so accept nothing but id characters. */
const checkId = (value, what) => {
  if (typeof value !== 'string' || !/^[\w-]+$/.test(value)) throw new DeployError(`${what} does not look like an id.`);
  return value;
};

const readIds = () => {
  const ids = savedIds();
  if (!ids.scriptId || !ids.deploymentId)
    throw new DeployError(
      'Set APPS_SCRIPT_ID and VITE_COMDIRECT_SCRIPT_ID in .env.local first. See README "Deploying the relay".\nNo relay yet? Run: npm run relay:create',
    );
  return ids;
};

/** Sets one value in .env.local and leaves the rest of the file as it is. */
const saveId = (name, value) => {
  if (!existsSync(ENV_FILE)) copyFileSync(path.join(ROOT, '.env.example'), ENV_FILE);
  const text = readFileSync(ENV_FILE, 'utf8');
  const line = new RegExp(`^${name}=.*$`, 'm');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const set = `${name}=${value}`;
  writeFileSync(
    ENV_FILE,
    line.test(text)
      ? text.replace(line, (old) => (old.endsWith('\r') ? `${set}\r` : set))
      : `${text}${text && !text.endsWith('\n') ? eol : ''}${set}${eol}`,
  );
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

const needTerminal = () => {
  if (!process.stdin.isTTY) throw new DeployError('Run this in a terminal: it asks before changing the live relay.');
};

/** What the user typed, or undefined after Ctrl+C. */
const ask = async (question) => {
  needTerminal();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const stop = new AbortController();
  // Ending here instead would skip the sign-out.
  rl.on('SIGINT', () => stop.abort());
  try {
    return await rl.question(question, { signal: stop.signal });
  } catch (e) {
    if (e.name === 'AbortError') return undefined;
    throw e;
  } finally {
    rl.close();
  }
};

const confirm = async (question) => /^y(es)?$/i.test(((await ask(`${question} [y/N] `)) ?? '').trim());

/** Runs work(tmp) with a temporary folder for clasp and its login, and always signs out and cleans up. */
const withClasp = async (work) => {
  const tmp = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'expenspot-relay-')));
  const authFile = path.join(tmp, 'login.json');
  process.env.clasp_config_auth = authFile; // clasp keeps its login here instead of in the user folder
  // Ctrl+C stops the running command, which then fails; this script goes on to sign out.
  const ignore = () => {};
  process.on('SIGINT', ignore);
  try {
    await work(tmp);
  } finally {
    await signOut(authFile);
    rmSync(tmp, { recursive: true, force: true });
    process.off('SIGINT', ignore);
  }
};

/**
 * Makes the relay the first time. Each id is saved as soon as it is known, so that
 * running this again after stopping halfway goes on with the same script.
 */
const create = async () => {
  needTerminal();
  const saved = savedIds();
  if (saved.deploymentId)
    throw new DeployError('.env.local already has a relay (VITE_COMDIRECT_SCRIPT_ID). To update it, run: npm run relay:deploy');
  if (saved.scriptId) {
    console.log(`.env.local already has a script: https://script.google.com/d/${saved.scriptId}/edit`);
    if (!(await confirm('Replace its code with this repo and deploy it?'))) {
      console.log('Nothing was changed.');
      return;
    }
  } else {
    console.log('First turn on the Apps Script API here: https://script.google.com/home/usersettings');
    if ((await ask('Press Enter when it is on. ')) === undefined) return;
  }

  await withClasp(async (tmp) => {
    await signIn(tmp, 'you use in the app');

    let { scriptId } = saved;
    if (!scriptId) {
      const cwd = path.join(tmp, 'new');
      mkdirSync(cwd);
      const made = JSON.parse(clasp('create-script --title "ExpenSpot relay" --json', { cwd, capture: true }));
      scriptId = checkId(made.scriptId, 'The new script id');
      saveId('APPS_SCRIPT_ID', scriptId);
    }

    const repo = claspProject(path.join(tmp, 'repo'), scriptId);
    writeScript(path.join(repo, 'src'));
    clasp('push --force', { cwd: repo });

    console.log(`
Now link the script to your Google Cloud project, the one with the app's client ID:
  1. Copy the project number from https://console.cloud.google.com/home/dashboard
  2. Open https://script.google.com/home/projects/${scriptId}/settings
  3. Under "Google Cloud Platform (GCP) Project", choose "Change project" and paste the number.
`);
    if ((await ask('Press Enter when it is linked. ')) === undefined) {
      console.log('\nNot deployed yet. To go on, run again: npm run relay:create');
      return;
    }

    const made = JSON.parse(clasp('create-deployment --json', { cwd: repo, capture: true }));
    const deploymentId = checkId(made.deploymentId, 'The new deployment id');
    saveId('VITE_COMDIRECT_SCRIPT_ID', deploymentId);
    console.log(`
Relay created. Both ids are saved in .env.local. What is left:
  1. On GitHub, Settings > Secrets and variables > Actions > Variables, add
     COMDIRECT_SCRIPT_ID = ${deploymentId}
     and run the "Deploy to GitHub Pages" workflow again.
  2. Add your keys as script properties. See README "Create the relay".
  3. In the app, sign out and in again.
`);
  });
};

/**
 * Deploys the working folder after asking, or, from the hook, the pushed commit
 * without asking: then the live code must be what was last pushed, so that an edit
 * made in the online editor is never overwritten unseen.
 */
const deploy = async (pushed) => {
  const { scriptId, deploymentId } = readIds();

  await withClasp(async (tmp) => {
    const live = claspProject(path.join(tmp, 'live'), scriptId);
    const repo = claspProject(path.join(tmp, 'repo'), scriptId);
    writeScript(path.join(repo, 'src'), pushed?.commit);

    await signIn(tmp);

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
  });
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
  if (command === 'pre-push') await prePush();
  else if (command === 'create') await create();
  else if (command === undefined) {
    run('npm test');
    await deploy();
  } else throw new DeployError(`Unknown command: ${command}`);
} catch (e) {
  if (!(e instanceof DeployError)) throw e;
  console.error(`\n${e.message}`);
  process.exitCode = 1;
}
