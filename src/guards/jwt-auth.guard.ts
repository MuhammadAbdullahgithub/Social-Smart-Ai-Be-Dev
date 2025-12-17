import { Model } from 'mongoose';
import * as jwt from 'jsonwebtoken';
import {
  Injectable,
  ExecutionContext,
  HttpStatus,
  CanActivate,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { User, UserDocument } from 'src/modules/user/user.schema';
import { AUTH_ERRORS } from 'src/constants/api-response/auth.response';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  // @ts-ignore
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const authorizationHeader = request.headers.authorization;

    if (authorizationHeader && authorizationHeader.startsWith('Bearer ')) {
      const token = authorizationHeader.substring(7);
      const tokenPayload = jwt.decode(token) as jwt.JwtPayload;

      request['user'] = { id: tokenPayload.sub, email: tokenPayload.email };
      request['organizationId'] = request.headers['x-organization-id'];

      const timestamp = Math.floor(Date.now() / 1000);

      if (!tokenPayload.exp || timestamp > tokenPayload?.exp) {
        return SerializeHttpResponse(
          null,
          HttpStatus.UNAUTHORIZED,
          AUTH_ERRORS.UNAUTHORIZED
        );
      }

      const userId = tokenPayload?.sub;
      const user = await this.userModel.findById(userId);

      if (!user) {
        return SerializeHttpResponse(
          null,
          HttpStatus.UNAUTHORIZED,
          AUTH_ERRORS.UNAUTHORIZED
        );
      }

      // User validation - you can add custom logic here based on your business requirements
      // For now, all users with valid tokens are allowed

      return true;
    }

    return SerializeHttpResponse(
      null,
      HttpStatus.UNAUTHORIZED,
      AUTH_ERRORS.UNAUTHORIZED
    );
  }
}
