/**
 * Composition root: the ONLY place where concrete implementations are chosen and wired together.
 *
 *   env ► store (Redis | memory) ─┐
 *   env ► sms driver ────────────┼► otpService ─┐
 *   env ► user repository (SQLite)┘               ├► authService ► controller ► routes ► app
 *   env ► token service ──────────────────────────┘
 */
import { env } from './config/env.js';
import { createStore } from './store/index.js';
import { createSmsDriver } from './sms/index.js';
import { createUserRepository } from './repositories/userRepository.js';
import { createOrderRepository } from './repositories/orderRepository.js';
import { createOtpService } from './services/otpService.js';
import { createTokenService } from './services/tokenService.js';
import { createAuthService } from './services/authService.js';
import { createOrderService } from './services/orderService.js';
import { createApp } from './app.js';

const store = await createStore(env.redisUrl);
const sms = createSmsDriver(env);
const userRepo = createUserRepository(env.dbPath);
const orderRepo = createOrderRepository({ db: userRepo.db });
orderRepo.init();

const otpService = createOtpService({ store, sms, config: env.otp });
const tokenService = createTokenService({ secret: env.jwt.secret, expiresInSeconds: env.jwt.expiresInSeconds });
const authService = createAuthService({ otpService, userRepo, tokenService });
const orderService = createOrderService({ orderRepository: orderRepo });

const app = createApp({
  otpService,
  authService,
  userRepository: userRepo,
  orderService,
  tokenService,
  config: env,
});

const server = app.listen(env.port, () => console.info(`🛒 Shoe store auth running → http://localhost:${env.port}`));
setInterval(() => {}, 1000 * 60 * 60);

// Graceful shutdown (Docker / PM2 send SIGTERM).
const shutdown = async () => {
  server.close(async () => {
    await store.close();
    userRepo.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
