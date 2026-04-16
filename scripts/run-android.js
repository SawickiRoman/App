const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

function parseJavaMajor(output) {
  const match = output.match(/version "(\d+)(?:\.\d+)?/);
  return match ? Number(match[1]) : null;
}

function readJavaMajor(javaExe) {
  const result = spawnSync(javaExe, ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
  });

  if (result.error) {
    return null;
  }

  return parseJavaMajor(`${result.stdout || ''}\n${result.stderr || ''}`);
}

function appendCandidate(candidates, seen, javaHome) {
  if (!javaHome || seen.has(javaHome)) {
    return;
  }

  const javaExe = path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
  if (!fs.existsSync(javaExe)) {
    return;
  }

  seen.add(javaHome);
  candidates.push({ javaHome, javaExe });
}

function collectJavaCandidates() {
  const candidates = [];
  const seen = new Set();

  appendCandidate(candidates, seen, process.env.JAVA_HOME);

  if (process.platform === 'win32') {
    appendCandidate(candidates, seen, 'D:\\Programs\\Android studio\\jbr');

    const gradleJdksDir = path.join(process.env.USERPROFILE || '', '.gradle', 'jdks');
    if (fs.existsSync(gradleJdksDir)) {
      for (const entry of fs.readdirSync(gradleJdksDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          appendCandidate(candidates, seen, path.join(gradleJdksDir, entry.name));
        }
      }
    }
  }

  return candidates;
}

function selectJavaHome() {
  const candidates = collectJavaCandidates();
  let fallback = null;

  for (const candidate of candidates) {
    const major = readJavaMajor(candidate.javaExe);
    if (!major) {
      continue;
    }

    const withVersion = { ...candidate, major };
    if (major >= 17 && major <= 21) {
      return withVersion;
    }

    if (!fallback) {
      fallback = withVersion;
    }
  }

  return fallback;
}

function buildEnv() {
  const env = { ...process.env };
  const selected = selectJavaHome();
  const pathKey =
    Object.keys(env).find((key) => key.toLowerCase() === 'path') ||
    (process.platform === 'win32' ? 'Path' : 'PATH');
  const currentPath = env[pathKey] || '';

  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === 'path' && key !== pathKey) {
      delete env[key];
    }
  }

  if (!selected) {
    env.NODE_BINARY = process.execPath;
    return env;
  }

  env.JAVA_HOME = selected.javaHome;
  const separator = process.platform === 'win32' ? ';' : ':';
  env[pathKey] = `${path.join(selected.javaHome, 'bin')}${separator}${currentPath}`;
  env.NODE_BINARY = process.execPath;

  if (selected.major >= 17 && selected.major <= 21) {
    console.log(`Using Java ${selected.major} from ${selected.javaHome}`);
  } else {
    console.warn(
      `Using Java ${selected.major} from ${selected.javaHome}. React Native Android builds usually require Java 17-21.`,
    );
  }

  return env;
}

function hasExplicitPort(args) {
  return args.some((arg, index) => {
    if (arg === '--port' || arg === '-p') {
      return true;
    }

    if (arg.startsWith('--port=')) {
      return true;
    }

    if (arg === '-p' && typeof args[index + 1] === 'string') {
      return true;
    }

    return false;
  });
}

function skipsBundler(args) {
  return args.includes('--no-bundler');
}

const expoCli = require.resolve('expo/bin/cli');
const passthroughArgs = process.argv.slice(2);
const defaultPortArgs =
  hasExplicitPort(passthroughArgs) || skipsBundler(passthroughArgs) ? [] : ['--port', '8081'];
const args = [expoCli, 'run:android', ...defaultPortArgs, ...passthroughArgs];

const child = spawn(process.execPath, args, {
  cwd: path.resolve(__dirname, '..'),
  env: buildEnv(),
  stdio: 'inherit',
  windowsHide: false,
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
