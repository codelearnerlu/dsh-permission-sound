import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';

const MIN_GAP_MS = 600;
let lastPlayedAt = 0;
let soundPath;
let nativePlayer;

function log(message) {
  try {
    appendFileSync(join(homedir(), '.dsh', 'permission-sound.log'), `${new Date().toISOString()} ${message}\n`, 'utf8');
  } catch (error) {
    // Logging must never interfere with the notification.
  }
}

const TASK_END_FILES = {
  'frag:cost_a': 'cost-default.wav',
  'frag:end_a': 'task-end-a.wav',
  'frag:exp_orb': 'minecraft-exp-orb.wav',
  'frag:ask_a': 'ask-default.wav',
  'frag:approve_a': 'approve-default.wav',
};

function profileDirectory() {
  return process.env.DSH_PROFILE_DIR || process.cwd();
}

function selectedTaskEndFile() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  const profile = process.env.DSH_PROFILE || 'desktop';
  const candidates = [
    join(home, '.dshw-usage.json'),
    join(home, 'profiles', 'web', '.dshw-usage.json'),
    join(home, 'profiles', profile, '.dshw-usage.json'),
  ];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      const value = JSON.parse(readFileSync(file, 'utf8'));
      const selected = value && value.settings && value.settings.taskEnd
        ? value.settings.taskEnd.sel
        : undefined;
      if (typeof selected === 'string' && TASK_END_FILES[selected] !== undefined) {
        return TASK_END_FILES[selected];
      }
    } catch (error) {
      // A partially written ledger must not block the notification.
    }
  }
  return undefined;
}

function resolveTaskEndSound() {
  const profile = profileDirectory();
  const assets = join(profile, 'node_modules', 'dsh-whale-widget', 'assets');
  const preferred = selectedTaskEndFile();
  const names = preferred === undefined
    ? ['cost-default.wav', 'task-end-a.wav']
    : [preferred, 'cost-default.wav', 'task-end-a.wav'];
  for (const name of names) {
    const file = join(assets, name);
    if (existsSync(file)) return file;
  }

  const homeProfile = join(
    process.env.DSH_HOME || join(homedir(), '.dsh'),
    'profiles',
    process.env.DSH_PROFILE || 'desktop',
    'node_modules',
    'dsh-whale-widget',
    'assets',
  );
  for (const name of names) {
    const file = join(homeProfile, name);
    if (existsSync(file)) return file;
  }
  return undefined;
}

function launch(command, args, options = {}) {
  try {
    const child = spawn(command, args, {
      stdio: 'ignore',
      windowsHide: true,
      ...options,
    });
    child.on('error', () => {});
    child.unref();
    return child;
  } catch (error) {
    return undefined;
  }
}

function playWithWinmm(file) {
  if (process.platform !== 'win32') return false;
  if (nativePlayer === undefined) {
    try {
      const requireFromProfile = createRequire(join(profileDirectory(), 'package.json'));
      const koffi = requireFromProfile('koffi');
      const winmm = koffi.load('winmm.dll');
      const playSound = winmm.func('bool __stdcall PlaySoundW(const char16_t *pszSound, void *hmod, uint32_t fdwSound)');
      // SND_FILENAME | SND_ASYNC | SND_NODEFAULT
      nativePlayer = (path) => playSound(path, null, 0x00020000 | 0x00000001 | 0x00000002);
      log('winmm player loaded');
    } catch (error) {
      nativePlayer = null;
      log(`winmm unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (nativePlayer === null) return false;
  try {
    const played = Boolean(nativePlayer(file));
    log(`winmm play ${played ? 'ok' : 'false'}: ${file}`);
    return played;
  } catch (error) {
    log(`winmm play error: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

function playFeedbackSound() {
  const now = Date.now();
  if (now - lastPlayedAt < MIN_GAP_MS) return;
  if (soundPath === undefined) soundPath = resolveTaskEndSound();
  if (soundPath === undefined) {
    log('sound path missing');
    return;
  }
  lastPlayedAt = now;

  if (process.platform === 'win32') {
    // Play in-process with winmm so a minimized/background Host does not depend
    // on a new PowerShell process being scheduled by the shell.
    if (playWithWinmm(soundPath)) return;
    const escaped = soundPath.replace(/'/g, "''");
    const script = `$p = New-Object System.Media.SoundPlayer '${escaped}'; $p.PlaySync()`;
    log('fallback to PowerShell SoundPlayer');
    launch('powershell.exe', [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-WindowStyle',
      'Hidden',
      '-Command',
      script,
    ], { detached: true });
    return;
  }

  if (process.platform === 'darwin') {
    launch('afplay', [soundPath], { detached: true });
    return;
  }

  const player = launch('paplay', [soundPath], { detached: true });
  if (player !== undefined) {
    player.on('error', () => {
      launch('aplay', ['-q', soundPath], { detached: true });
    });
  }
}

function sessionHeaderOf(ctx, agent) {
  // DSH 0.3 exposed agent.session.header. DSH 0.4's public Agent is only
  // { id }, so look up the live Session by the same id instead.
  const legacy = agent && agent.session && agent.session.header;
  if (legacy !== undefined) return legacy;
  if (!agent || typeof agent.id !== 'string') return undefined;
  try {
    return ctx?.get?.('sessions')?.get?.(agent.id)?.header;
  } catch (error) {
    return undefined;
  }
}

export function isSubagent(ctx, agent) {
  const header = sessionHeaderOf(ctx, agent);
  if (!header) return false;
  return header.origin === 'subagent' || (typeof header.delegationDepth === 'number' && header.delegationDepth > 0);
}

function handleAgentStatus(ctx, payload) {
  if (!payload || payload.status !== 'idle' || !payload.agent) return;
  // agent/status is emitted for running -> idle transitions of every live Agent.
  // Subagents are internal work; only the user-facing session should finish loudly.
  if (isSubagent(ctx, payload.agent)) return;
  log(`agent/status idle agent=${payload.agent.id}`);
  try {
    playFeedbackSound();
  } catch (error) {
    log(`task-end play error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function handleRequest(kind, request, next, seen) {
  if (request !== null && typeof request === 'object') {
    if (seen.has(request)) return next();
    seen.add(request);
  }
  if (kind === 'approval') {
    log(`approval/request tool=${request && request.toolName ? request.toolName : '?'}`);
  } else {
    const count = request && Array.isArray(request.questions) ? request.questions.length : 0;
    log(`user-questions/request count=${count}`);
  }
  try {
    playFeedbackSound();
  } catch (error) {
    log(`${kind} play error: ${error instanceof Error ? error.message : String(error)}`);
  }
  return next();
}

function installListeners(ctx, seen) {
  // DSH 0.3's Web answerer can claim the waterfall; run before it and delegate with next().
  const options = { prepend: true };
  ctx.on('approval/request', (request, next) => handleRequest('approval', request, next, seen), options);
  ctx.on('user-questions/request', (request, next) => handleRequest('questions', request, next, seen), options);
}

/**
 * Play the same WAV the whale widget uses for task completion whenever the
 * model asks for a permission decision or structured user input (including
 * plan review). Both listeners delegate with next(), so they never claim or
 * change the request.
 */
export function apply(ctx) {
  log('plugin loaded');
  const seen = new WeakSet();
  const attach = (agent) => {
    if (agent === undefined || agent === null || agent.ctx === undefined) return;
    log(`attach agent ${agent.id}`);
    installListeners(agent.ctx, seen);
  };
  const agents = ctx.get('agents');
  if (agents !== undefined && typeof agents.list === 'function') {
    for (const agent of agents.list()) attach(agent);
    ctx.on('agent/created', ({ agent }) => attach(agent));
  }
  installListeners(ctx, seen);
  // Scoped events may be filtered at the root; global listeners bypass that filter.
  ctx.on('approval/request', (request, next) => handleRequest('approval', request, next, seen), { global: true, prepend: true });
  ctx.on('user-questions/request', (request, next) => handleRequest('questions', request, next, seen), { global: true, prepend: true });
  // DSH 0.3 / 0.4: notify when a user-facing turn finishes and the Agent returns to idle.
  ctx.on('agent/status', (payload) => handleAgentStatus(ctx, payload), { global: true, prepend: true });
}
