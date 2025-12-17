import { JwtModule } from '@nestjs/jwt';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CONFIG } from 'src/constants/config.constant';
import { JwtStrategy } from 'src/strategies/jwt.strategy';
import { OtpService } from 'src/modules/auth/otp.service';
import { AuthService } from 'src/modules/auth/auth.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmailModule } from 'src/modules/email/email.module';
import { Otp, OtpSchema } from 'src/modules/auth/otp.schema';
import { AuthController } from 'src/modules/auth/auth.controller';
import { SocialAuthService } from './social-auth.service';
import { UserModule } from '../user/user.module';
import { User, UserSchema } from '../user/user.schema';
import { SESMailService } from '../email/ses-email.service';

const MODEL = [
  { name: User.name, schema: UserSchema },
  { name: Otp.name, schema: OtpSchema },
];

@Module({
  imports: [
    MongooseModule.forFeature(MODEL),
    EmailModule,
    UserModule,
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        return {
          secret: configService.get<string>(CONFIG.JWT_SECRET),
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SocialAuthService,
    OtpService,
    JwtStrategy,
    SESMailService,
  ],
  exports: [AuthService, JwtStrategy],
})
export class AuthModule {}
