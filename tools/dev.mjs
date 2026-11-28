// Starts the game server and the Vite dev server together.
// Usage: npm run dev   then open http://localhost:5173/ember/
import { spawn } from 'node:child_process';

const processes = [
  { name: 'server', args: ['run', 'dev', '--workspace', 'Server'] },
  { name: 'client', args: ['run', 'dev', '--workspace', 'Client'] },
];

const children = processes.map(({ name, args }) => {
  const child = spawn('npm', args, { stdio: 'inherit', shell: true });
  child.on('exit', (code) => {
    console.log(`[dev] ${name} exited with code ${code}`);
    shutdown();
  });
  return child;
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
