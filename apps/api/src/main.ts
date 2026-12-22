import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { existsSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import fastifyStatic from '@fastify/static';
import { AppModule } from './app.module';
import { TransformInterceptor, HttpExceptionFilter } from './shared/http';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ logger: false }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Dock Data Center API')
    .setDescription('视频指标观测台课程版 API')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const webDist = resolve(__dirname, '../../web/dist');
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist, prefix: '/', wildcard: false });
  }

  await app.init();
  if (existsSync(webDist)) {
    const instance = app.getHttpAdapter().getInstance();
    const serveIndex = (request: { url: string }, reply: any) => {
      if (request.url.startsWith('/api')) {
        reply.code(404).send({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
        return;
      }
      const pathname = request.url.split('?')[0].replace(/^\//, '');
      const filePath = join(webDist, pathname);
      if (pathname && existsSync(filePath) && statSync(filePath).isFile()) {
        reply.sendFile(pathname);
        return;
      }
      reply.sendFile('index.html');
    };
    instance.get('/*', serveIndex);
  }

  const port = Number(process.env.PORT || 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`[dock-data-center-api] listening on http://127.0.0.1:${port}`);
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
