// FW-API-042: turns the crash a clock reports in its state into function names and source lines.
//   npm run fw:decode-crash                 asks CLOCTECK_HOST (or tubeclock.local)
//   npm run fw:decode-crash -- <host>       names the clock
//   npm run fw:decode-crash -- --file s.json  reads a saved state instead
// Needs the ELF of the exact build the clock runs, which build.sh keeps as
// firmware/build/device/tubeclock-<version>.elf. The token comes from .env and is never printed.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readEnv = (key) => {
  const lines = [...readFileSync(resolve(root, '.env'), 'utf8').matchAll(new RegExp(`^${key}=(.*)$`, 'gm'))];
  return lines.length ? lines.at(-1)[1].trim().replace(/^"(.*)"$/, '$1') : '';
};

const args = process.argv.slice(2);
let state;
if (args[0] === '--file') {
  state = JSON.parse(readFileSync(args[1], 'utf8'));
} else {
  const host = args[0] || readEnv('CLOCTECK_HOST') || 'tubeclock.local';
  const token = readEnv('FW_API_TOKEN');
  if (!token) throw new Error('FW_API_TOKEN is empty in .env');
  const r = await fetch(`http://${host}/api/state`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`${host} answered ${r.status}`);
  state = await r.json();
}

console.log(`version ${state.version}, last reset: ${state.resetReason ?? 'not reported'}`);
// FW-API-044
if (Number.isInteger(state.ledRetries)) console.log(`LED frames sent again: ${state.ledRetries}, dropped: ${state.ledDropped}, in ${state.uptimeS} s`);
if (!state.crash) {
  console.log(state.crash === null ? 'no crash recorded since the last start' : 'this firmware does not report crashes');
  process.exit(0);
}

const { exccause, step, upS, txDbm, ...addrs } = state.crash;
// FW-API-043: the last step is known even when there is no ELF to decode the addresses with.
console.log(step === undefined ? 'last step not recorded' : `last step ${step}, after ${upS} s, sending at ${txDbm} dBm`);

// The version and the addresses come from the clock, so only the expected forms go any further.
if (!/^[0-9a-z][0-9a-z.-]*$/i.test(state.version)) throw new Error('the clock reported an unusable version');
const elf = resolve(root, 'firmware', 'build', 'device', `tubeclock-${state.version}.elf`);
if (!existsSync(elf)) throw new Error(`no ELF for ${state.version}: expected ${elf}`);

console.log(`exccause ${exccause}`);
// Zero means "not recorded"; only code in IRAM (0x401...) or flash (0x402...) has a source line.
const named = Object.entries(addrs).filter(([, a]) => /^0x40[12][0-9a-f]{5}$/i.test(a));
for (const [name, a] of Object.entries(addrs)) if (!named.some(([n]) => n === name)) console.log(`${name.padEnd(8)} ${a}`);
if (!named.length) process.exit(0);

const tool = 'xtensa-lx106-elf-addr2line';
const toWsl = (p) => p.replace(/^([A-Za-z]):\\/, (_, d) => `/mnt/${d.toLowerCase()}/`).replace(/\\/g, '/');
const windows = process.platform === 'win32';
// `wsl -e` passes the arguments as they are, where `wsl --` would hand them to a shell to split again.
const run = (cmd, ...cmdArgs) =>
  execFileSync(windows ? 'wsl' : cmd, windows ? ['-d', 'Ubuntu-24.04', '-e', cmd, ...cmdArgs] : cmdArgs, { encoding: 'utf8', windowsHide: true }).trim();
// The toolchain comes with the ESP8266 core that build.sh compiles with. The shell only finds it; the
// tool itself runs without one.
const bin = run('sh', '-c', 'ls -d ~/.arduino15/packages/esp8266/tools/xtensa-lx106-elf-gcc/*/bin | tail -n 1');
const out = run(`${bin}/${tool}`, '-pfiaC', '-e', windows ? toWsl(elf) : elf, ...named.map(([, a]) => a)).split('\n');
// -i adds lines for inlined callers, each starting with " (inlined by)"; group them under their address.
let i = 0;
for (const line of out) {
  if (line.startsWith(' (inlined by)')) console.log(`         ${line.trim()}`);
  else console.log(`${(named[i++]?.[0] ?? '').padEnd(8)} ${line}`);
}
