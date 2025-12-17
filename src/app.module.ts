import { Module, Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { CONFIG } from 'src/constants/config.constant';

import { AppService } from './app.service';
import { AppController } from './app.controller';

import { AuthModule } from './modules/auth/auth.module';
import { MediaModule } from './modules/media/media.module';
import { StripeModule } from './modules/stripe/stripe.module';
import { UserModule } from './modules/user/user.module';
import { DataScrapingModule } from './modules/data-scraping/data-scraping.module';
import { StrategyModule } from './modules/strategy/strategy.module';
import { ContentPlanModule } from './modules/content-plan/content-plan.module';
import { CronModule } from './modules/cron/cron.module';

import { User, UserSchema } from './modules/user/user.schema';

const logger = new Logger('AppModule');

const MODELS = [{ name: User.name, schema: UserSchema }];

const CONFIG_MODULE = ConfigModule.forRoot({
  isGlobal: true,
  cache: true,
  // Agar .env.local present ho to usay bhi allow karo (first match wins)
  envFilePath: ['.env.local', '.env'],
});

// ---- Helper: sanitize & validate Mongo URI ----
function sanitizeMongoUri(raw: string | undefined | null): string {
  let uri = (raw || '').trim();

  // Common mistake: entire "MONGODB_URI=..." value env me aa jana
  // is case me "mongodb" substring se aage ka cut karke sahi URI nikalo
  const idx = uri.toLowerCase().indexOf('mongodb');
  if (idx > 0) {
    uri = uri.slice(idx);
  }

  // Final validation
  const ok = /^mongodb(\+srv)?:\/\//i.test(uri);
  if (!ok) {
    throw new Error(
      `Invalid MongoDB URI. Expected to start with "mongodb://" or "mongodb+srv://", got: "${uri.slice(0, 40)}..."`
    );
  }
  return uri;
}

// ---- Mongoose connection (with masking & helpful logs) ----
const MONGOOSE_MODULE = MongooseModule.forRootAsync({
  imports: [ConfigModule],
  useFactory: async (configService: ConfigService) => {
    // env key mapping (CONFIG.MONGODB_URI should be "MONGODB_URI")
    const raw = configService.get<string>(CONFIG.MONGODB_URI) ?? process.env.MONGODB_URI;
    const uri = sanitizeMongoUri(raw);

    // masked log (credentials hide)
    const masked = uri.replace(/\/\/[^@]*@/, '//<creds>@');
    logger.log(`Mongo URI (masked): ${masked}`);

    return {
      uri,
      // NOTE: Agar aapne DB name URI me include nahi kiya to yahan set kar sakte ho:
      // dbName: 'socialsmartai',
      writeConcern: { w: 'majority', wtimeout: 5000 },
    };
  },
  inject: [ConfigService],
});

const MODULES = [
  UserModule,
  AuthModule,
  MediaModule,
  StripeModule,
  DataScrapingModule,
  StrategyModule,
  ContentPlanModule,
  CronModule,

  CONFIG_MODULE,
  MONGOOSE_MODULE,
  MongooseModule.forFeature(MODELS),
];

@Module({
  imports: MODULES,
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
