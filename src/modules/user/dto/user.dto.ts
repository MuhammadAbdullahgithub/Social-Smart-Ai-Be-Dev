import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { USER_ROLES } from 'src/constants/user.constant';
import { OTP_TYPE } from 'src/types/otp.type';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  

  
}

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(USER_ROLES)
  @IsOptional()
  role?: USER_ROLES;

  @IsString()
  @MinLength(6)
  @IsOptional()
  password?: string;
}

export class ChangeEmailDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class ChangeImageDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Profile image file',
  })
  image: any;
}

export class UpdateNameDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  lastName: string;
}

export class ChangeEmailRequestDto {
  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  newEmail: string;
}

export class ChangePasswordRequestDto {
  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class SetNewPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  newPassword: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  confirmPassword: string;
}

export class VerifyOtpWithFlagDto {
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

  @ApiProperty({ description: 'Additional data for verification (e.g., new email, new password)' })
  @IsOptional()
  additionalData?: any;
}
