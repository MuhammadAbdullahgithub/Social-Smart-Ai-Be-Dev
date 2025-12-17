import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Otp, OtpDocument } from './otp.schema';
import { EmailService } from '../email/email.service';
import { CONFIG, EMAIL_TOKEN_VALIDITY } from 'src/constants/config.constant';
import { OtpDto, UnifiedOtpDto } from './dto/otp.dto';
import { OTP_TYPE } from 'src/types/otp.type';
import { EMAIL_SUBJECT } from 'src/types/email.type';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { AUTH_ERRORS } from 'src/constants/api-response/auth.response';
import { generateRandomOTPNumber } from 'src/utils/auth.util';
import { ITemplates } from 'src/types/templates.type';
import {
  OTP_ERROR,
  OTP_SUCCESS,
} from 'src/constants/api-response/otp.response';
import { TOKEN_TYPES } from 'src/constants/auth.constant';
import { JwtService } from '@nestjs/jwt';
import { UserEmailDto } from './dto/forgot-password.dto';
import { User } from '../user/user.schema';
import { SESMailService } from '../email/ses-email.service';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Otp.name) private readonly otpModel: Model<OtpDocument>,
    private readonly emailService: EmailService,
    private readonly sesEmailService: SESMailService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService
  ) {}

  private shouldBypass(): boolean {
    // Bypass rules for local/dev
    return process.env.SKIP_EMAIL === 'true' || process.env.NODE_ENV !== 'prod';
  }

  async generateOTP(
    userInput: UserEmailDto,
    accessType: OTP_TYPE,
    subject: EMAIL_SUBJECT
  ) {
    const user = await this.userModel.findOne({ email: userInput.email.toLowerCase() });

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        AUTH_ERRORS.USER_NOT_FOUND
      );
    }

    const otp = generateRandomOTPNumber(4);

    await this.otpModel.updateMany(
      {
        email: userInput.email.toLowerCase(),
        accessType,
        createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
      },
      { isVerified: true }
    );

    await this.otpModel.create({
      otp,
      accessType,
      isVerified: false,
      email: userInput.email.toLowerCase(),
    });

    const emailData = { otp, name: `${user.firstName} ${user.lastName}`, email: user.email };

    // Choose template based on OTP type
    let templateName = ITemplates.OTP;
    if (accessType === OTP_TYPE.SIGNUP) {
      templateName = ITemplates.OTP_VERIFICATION;
    } else if (accessType === OTP_TYPE.FORGOT_PASSWORD) {
      templateName = ITemplates.OTP_PASSWORD_RESET;
    } else if (accessType === OTP_TYPE.CHANGE_EMAIL) {
      templateName = ITemplates.OTP_VERIFICATION;
    } else if (accessType === OTP_TYPE.CHANGE_PASSWORD) {
      templateName = ITemplates.OTP_PASSWORD_RESET;
    }

    // DEV BYPASS: don't send email locally
    if (this.shouldBypass()) {
      this.logger.warn(`DEV BYPASS: Email skipped → OTP for ${emailData.email}: ${emailData.otp}`);
    } else {
      const template = await this.emailService.loadTemplate(templateName, emailData);
      await this.sesEmailService.sendEmailLegacy(user.email, subject, template);
    }

    return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.GENERATE_OTP);
  }

  generateToken(
    userId: string,
    email: string,
    expiresIn: string,
    type: TOKEN_TYPES
  ) {
    const payload = { sub: userId, email, type };
    const secret = this.configService.get<string>(CONFIG.JWT_SECRET);

    return this.jwtService.sign(payload, { secret, expiresIn });
  }

  async validateOTP(userInput: OtpDto, accessType: OTP_TYPE) {
    // DEV BYPASS: directly return reset token without checking OTP
    if (this.shouldBypass() && accessType === OTP_TYPE.FORGOT_PASSWORD) {
      const resetToken = this.generateToken(
        '',
        userInput.email.toLowerCase(),
        EMAIL_TOKEN_VALIDITY,
        TOKEN_TYPES.RESET_PASSWORD_TOKEN
      );
      this.logger.warn(`DEV BYPASS: validateOTP → issuing resetToken without OTP check for ${userInput.email}`);
      return SerializeHttpResponse(
        { resetToken },
        HttpStatus.OK,
        OTP_SUCCESS.VERIFIED_OTP
      );
    }

    const otpRecord = await this.otpModel.findOne({
      email: userInput.email.toLowerCase(),
      otp: userInput.otp,
      accessType: accessType,
    });

    if (!otpRecord) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_NOT_VERIFIED
      );
    }

    if (otpRecord.isVerified) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    // Check if OTP has expired (120 seconds = 2 minutes)
    const otpAge = Date.now() - otpRecord.createdAt.getTime();
    const expirationTime = 120 * 1000; // 120 seconds in milliseconds

    if (otpAge > expirationTime) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    const resetToken = this.generateToken(
      '',
      userInput.email,
      EMAIL_TOKEN_VALIDITY,
      TOKEN_TYPES.RESET_PASSWORD_TOKEN
    );

    return SerializeHttpResponse(
      { resetToken },
      HttpStatus.OK,
      OTP_SUCCESS.VERIFIED_OTP
    );
  }

  async verifySignupOtp(userInput: OtpDto) {
    // DEV BYPASS: mark email verified without checking OTP
    if (this.shouldBypass()) {
      await this.userModel.findOneAndUpdate(
        { email: userInput.email.toLowerCase() },
        { emailVerified: true }
      );
      this.logger.warn(`DEV BYPASS: verifySignupOtp → emailVerified=true for ${userInput.email}`);
      return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.VERIFIED_OTP);
    }

    const otpRecord = await this.otpModel.findOne({
      email: userInput.email.toLowerCase(),
      otp: userInput.otp,
      accessType: OTP_TYPE.SIGNUP,
    });

    if (!otpRecord) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_NOT_VERIFIED
      );
    }

    if (otpRecord.isVerified) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    // Check if OTP has expired (120 seconds = 2 minutes)
    const otpAge = Date.now() - otpRecord.createdAt.getTime();
    const expirationTime = 120 * 1000; // 120 seconds in milliseconds

    if (otpAge > expirationTime) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    await this.userModel.findOneAndUpdate(
      { email: userInput.email.toLowerCase() },
      { emailVerified: true }
    );

    return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.VERIFIED_OTP);
  }

  async verifyUnifiedOtp(userInput: UnifiedOtpDto) {
    // DEV BYPASS: generic handler — mark verified or return reset token
    if (this.shouldBypass()) {
      if (userInput.otpType === OTP_TYPE.SIGNUP) {
        await this.userModel.findOneAndUpdate(
          { email: userInput.email.toLowerCase() },
          { emailVerified: true }
        );
        this.logger.warn(`DEV BYPASS: verifyUnifiedOtp → emailVerified=true for ${userInput.email}`);
        return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.VERIFIED_OTP);
      }

      if (userInput.otpType === OTP_TYPE.FORGOT_PASSWORD) {
        const resetToken = this.generateToken(
          '',
          userInput.email.toLowerCase(),
          EMAIL_TOKEN_VALIDITY,
          TOKEN_TYPES.RESET_PASSWORD_TOKEN
        );
        this.logger.warn(`DEV BYPASS: verifyUnifiedOtp → issuing resetToken without OTP check for ${userInput.email}`);
        return SerializeHttpResponse(
          { resetToken },
          HttpStatus.OK,
          OTP_SUCCESS.VERIFIED_OTP
        );
      }

      // For other OTP types in dev, just succeed
      this.logger.warn(`DEV BYPASS: verifyUnifiedOtp → success for ${userInput.email} (type ${userInput.otpType})`);
      return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.VERIFIED_OTP);
    }

    const otpRecord = await this.otpModel.findOne({
      email: userInput.email.toLowerCase(),
      otp: userInput.otp,
      accessType: userInput.otpType,
    });

    if (!otpRecord) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_NOT_VERIFIED
      );
    }

    if (otpRecord.isVerified) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    // Check if OTP has expired (120 seconds = 2 minutes)
    const otpAge = Date.now() - otpRecord.createdAt.getTime();
    const expirationTime = 120 * 1000; // 120 seconds in milliseconds

    if (otpAge > expirationTime) {
      return SerializeHttpResponse(
        null,
        HttpStatus.FORBIDDEN,
        OTP_ERROR.OTP_EXPIRED
      );
    }

    otpRecord.isVerified = true;
    await otpRecord.save();

    // Handle different OTP types
    if (userInput.otpType === OTP_TYPE.SIGNUP) {
      // For signup, mark email as verified
      await this.userModel.findOneAndUpdate(
        { email: userInput.email.toLowerCase() },
        { emailVerified: true }
      );
    }

    // For forgot password, return reset token
    if (userInput.otpType === OTP_TYPE.FORGOT_PASSWORD) {
      const resetToken = this.generateToken(
        '',
        userInput.email,
        EMAIL_TOKEN_VALIDITY,
        TOKEN_TYPES.RESET_PASSWORD_TOKEN
      );

      return SerializeHttpResponse(
        { resetToken },
        HttpStatus.OK,
        OTP_SUCCESS.VERIFIED_OTP
      );
    }

    // For signup/others, return success
    return SerializeHttpResponse(true, HttpStatus.OK, OTP_SUCCESS.VERIFIED_OTP);
  }
}
