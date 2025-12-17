import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, raw } from 'express';

import { AppModule } from 'src/app.module';
import { CustomValidationPipe } from 'src/common/validationPipe';

function cronsEnabled(): boolean {
  return process.env.ENABLE_CRONS === 'true';
}
async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });

  app.use('/stripe/webhook', raw({ type: 'application/json' }));
  console.log (cronsEnabled());
  app.use(json());

  const config = new DocumentBuilder()
   .setTitle('Social Smart AI')
   .setDescription('Social Smart AI API documentation')
   .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'none',
      tagsSorter: 'alpha',
    },
  });

  app.useGlobalPipes(
    new CustomValidationPipe({
      whitelist: true,
    })
  );

  await app.listen(process.env.PORT || 8080, () => {
    console.log(`Server is running on port ${process.env.PORT || 8080}`);
  });
}
bootstrap();
