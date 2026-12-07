import { createRequire } from 'node:module';
import { defineConfig } from 'vite';

const { handleRequest, prepareCache } = createRequire(import.meta.url)('./server/midi-proxy.cjs');

async function installMidiRoutes(server) {
  const cleanup = await prepareCache();
  server.httpServer?.once('close', () => clearInterval(cleanup));
  server.middlewares.use((request, response, next) => {
    if (!/^\/midi-(search|proxy)(\?|$)/.test(request.url)) return next();
    handleRequest(request, response).catch(next);
  });
}

export default defineConfig({
  plugins: [{
    name: 'midi-orchestra-api',
    configureServer: installMidiRoutes,
    configurePreviewServer: installMidiRoutes
  }]
});
