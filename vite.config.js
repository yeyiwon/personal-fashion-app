import { defineConfig, loadEnv } from 'vite';
import { attachDesignApproval } from './design/approval-dev.js';
import { vision } from './server/local-vision.mjs';
import { localIntent } from './server/local-intent.mjs';
import { localAgent } from './server/local-agent.mjs';
import weather from './api/weather.js';
import product from './api/product.js';
import shopping from './api/shopping.js';
import llm from './server/llmProxy.js';

function attach(server) {
  server.middlewares.use((req, res, next) => {
    const path = new URL(req.url || '/', 'http://localhost').pathname;
    if (path === '/api/room-vision' || path === '/api/styling-intent' || path === '/api/agent-model') {
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
        && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
      if (path === '/api/agent-model') return localAgent(req,res,local);
      return path === '/api/styling-intent' ? localIntent(req,res,local) : vision(req, res, local);
    }
    if (path === '/api/weather') return weather(req, res);
    if (path === '/api/product') return product(req, res);
    if (path === '/api/shopping') return shopping(req, res);
    if (path.startsWith('/api/llm/')) return llm(req, res);
    next();
  });
}
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'ADPICK_');
  for (const [key, value] of Object.entries(env))
    if (process.env[key] === undefined) process.env[key] = value;
  return {
    base: command === 'build' ? './' : '/',
    build: mode === 'design-studio' ? { rollupOptions: { input: { app: 'index.html', spatial: 'spatial.html' } } } : {},
    define:
      mode === 'design-studio'
        ? { 'import.meta.env.VITE_BELLO_DESIGN_STUDIO': JSON.stringify('1') }
        : {},
    plugins: [
      {
        name: 'wardrobe-service-api',
        configureServer(server) {
          attach(server);
          attachDesignApproval(server);
        },
        configurePreviewServer: attach,
      },
    ],
  };
});
