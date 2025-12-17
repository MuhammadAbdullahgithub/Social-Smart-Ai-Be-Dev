import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { UserService } from './user.service';
import { GetUser } from 'src/decorator/user.decorator';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/guards/jwt-auth.guard';
import { UpdateUserDto, ChangeImageDto, UpdateNameDto, ChangeEmailRequestDto, ChangePasswordRequestDto, SetNewPasswordDto, VerifyOtpWithFlagDto } from './dto/user.dto';
import { FileInterceptor } from '@nestjs/platform-express';

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('me')
  getCurrentUser(@GetUser('id') userId: string) {
    return this.userService.findOne(userId);
  }

  @Patch('change-image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image'))
  @ApiBody({ type: ChangeImageDto })
  changeUserImage(
    @GetUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    return this.userService.changeUserImage(userId, file);
  }

  @Patch('update-profile')
  updateProfile(
    @GetUser('id') userId: string,
    @Body() updateUserDto: UpdateUserDto
  ) {
    return this.userService.updateProfile(userId, updateUserDto);
  }

  @Patch('update-name')
  updateName(
    @GetUser('id') userId: string,
    @Body() updateNameDto: UpdateNameDto
  ) {
    return this.userService.updateName(userId, updateNameDto);
  }

  @Post('change-email-request')
  changeEmailRequest(
    @GetUser('id') userId: string,
    @Body() changeEmailDto: ChangeEmailRequestDto
  ) {
    return this.userService.changeEmailRequest(userId, changeEmailDto);
  }


  @Post('set-new-password')
  setNewPassword(
    @GetUser('id') userId: string,
    @Body() setNewPasswordDto: SetNewPasswordDto
  ) {
    return this.userService.setNewPassword(userId, setNewPasswordDto);
  }

  @Post('verify-otp-with-flag')
  verifyOtpWithFlag(
    @GetUser('id') userId: string,
    @Body() verifyOtpDto: VerifyOtpWithFlagDto
  ) {
    return this.userService.verifyOtpWithFlag(userId, verifyOtpDto);
  }
}
