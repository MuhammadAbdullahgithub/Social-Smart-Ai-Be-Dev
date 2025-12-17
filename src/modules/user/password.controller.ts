import {
  Controller,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { UserService } from './user.service';
import { ApiTags } from '@nestjs/swagger';
import { ChangePasswordRequestDto } from './dto/user.dto';

@Controller('password')
@ApiTags('Password')
export class PasswordController {
  constructor(private readonly userService: UserService) {}

  @Post('change-request')
  changePasswordRequest(
    @Body() changePasswordDto: ChangePasswordRequestDto
  ) {
    return this.userService.changePasswordRequest(changePasswordDto);
  }
}
