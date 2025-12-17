import {
  UserEmailDto,
  VerifyResetPasswordDto,
} from './dto/forgot-password.dto';
import { OtpDto, UnifiedOtpDto } from './dto/otp.dto';
import { OtpService } from './otp.service';
import { SignupDto } from './dto/signup.dto';
import { SignInDto } from './dto/signin.dto';
import { AuthService } from './auth.service';
import { OTP_TYPE } from 'src/types/otp.type';
import { UserService } from '../user/user.service';
import { GetUser } from 'src/decorator/user.decorator';
import { EMAIL_SUBJECT } from '../../types/email.type';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Body, Controller, Get, Post, Res, UseGuards } from '@nestjs/common';
import { GoogleDto } from './dto/google.dto';

@Controller('auth')
@ApiTags('Auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private readonly otpService: OtpService,
    private readonly userService: UserService
  ) {}

  @ApiBearerAuth()
  @Get('get-authenticated-user')
  @UseGuards(JwtAuthGuard)
  getAuthenticatedUser(@GetUser('id') userId: string) {
    return this.userService.findOne(userId);
  }

  @Post('signup')
  signup(@Body() signUpDto: SignupDto) {
    return this.authService.signup(signUpDto);
  }

  @Post('login')
  async login(@Body() signInDto: SignInDto) {
    return this.authService.signIn(signInDto);
  }

  @Post('forgot-password')
  async forgotPassword(@Body() data: UserEmailDto) {
    return this.otpService.generateOTP(
      data,
      OTP_TYPE.FORGOT_PASSWORD,
      EMAIL_SUBJECT.FORGOT_PASSWORD_OTP
    );
  }

  @Post('verify-otp')
  async verifyOtp(@Body() userInput: UnifiedOtpDto) {
    return this.otpService.verifyUnifiedOtp(userInput);
  }

  @Post('verify-reset-password')
  async verifyResetPassword(@Body() data: VerifyResetPasswordDto) {
    return this.authService.verifyResetPassword(data);
  }

  @ApiBearerAuth()
  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @GetUser('id') userId: string,
    @Body() data: ChangePasswordDto
  ) {
    return this.authService.changePassword(userId, data);
  }

  @Post('google-login')
  @ApiOperation({ summary: 'Google Authentication' })
  async googleAuth(@Body() googleDto: GoogleDto) {
    return await this.authService.handleGoogleAuth(googleDto);
  }
}
