import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, IsEnum } from 'class-validator';
import { OTP_TYPE } from 'src/types/otp.type';

export class OtpDto {
  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  otp: string;
}

export class UnifiedOtpDto {
  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  otp: string;

  @ApiProperty({ enum: OTP_TYPE, description: 'Type of OTP verification' })
  @IsEnum(OTP_TYPE)
  @IsNotEmpty()
  otpType: OTP_TYPE;
}
