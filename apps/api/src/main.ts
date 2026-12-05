import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { UploadsService } from './uploads/uploads.service';
import { PrismaService } from './prisma/prisma.service';
import { RedisIoAdapter } from './common/redis/socket.adapter';
import { installBigIntJson } from './common/bigint';

async function bootstrap(): Promise<void> {
  installBigIntJson();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const config = app.get(ConfigService);

  app.use(helmet());

  // Caddy is the only thing that talks to this process, and it sets X-Forwarded-For to
  // the real client IP (CF-Connecting-IP when Cloudflare is in front, the socket peer
  // when it is not). Without this, Express reports the proxy's container address as
  // req.ip for every request — which would key the rate limiter on a single value and
  // let one bucket throttle the whole site, and write that one address into every
  // audit record.
  app.set('trust proxy', 1);

  // Uploaded artwork. The names are random and never reused, so it can be cached hard.
  const uploads = app.get(UploadsService);
  app.useStaticAssets(uploads.storageDirectory, {
    prefix: config.get<string>('uploads.publicPath') ?? '/uploads',
    maxAge: '365d',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      // Helmet defends the API with a same-origin resource policy, which is right for
      // everything it answers — but artwork is loaded by the player site from another
      // origin, and without this the browser refuses to paint it. Relaxed here only.
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: config.get<string[]>('webOrigin', []),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // Broadcasts go through Valkey, so a round result reaches the players connected to
  // every replica rather than only the one that settled it.
  const sockets = new RedisIoAdapter(app);
  sockets.connect();
  app.useWebSocketAdapter(sockets);

  app.get(PrismaService).enableShutdownHooks(app);
  app.enableShutdownHooks();

  const port = config.get<number>('port', 4000);
  await app.listen(port);
  new Logger('Bootstrap').log(`API listening on :${port}`);
}

void bootstrap();
