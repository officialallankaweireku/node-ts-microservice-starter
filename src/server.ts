import { createApp } from './app.js';
import { log } from './logger.js';

const port = Number(process.env.PORT ?? 3000);
const server = createApp();

server.listen(port, () => {
  log('info', 'server_started', { port });
});

function shutdown(signal: string): void {
  log('info', 'server_shutting_down', { signal });
  server.close(() => {
    log('info', 'server_stopped', { signal });
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
