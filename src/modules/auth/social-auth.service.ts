import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../user/user.schema';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { AUTH_ERRORS, AUTH_SUCCESS } from 'src/constants/api-response/auth.response';
import { JwtService } from '@nestjs/jwt';
import { CONFIG, DEFAULT_TOKEN_VALIDITY } from 'src/constants/config.constant';
import { TOKEN_TYPES } from 'src/constants/auth.constant';

@Injectable()
export class SocialAuthService {
  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    private configService: ConfigService,
    private jwtService: JwtService,
  ) {}

  async verifyGoogleToken(access_token: string) {
    try {
      const tokenInfoUrl = `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${access_token}`;
      const response = await fetch(tokenInfoUrl);
      const payload: { 
        email?: string; 
        name?: string; 
        given_name?: string; 
        family_name?: string; 
        picture?: string;
      } = await response.json();

      if (!payload || !payload.email) {
        return SerializeHttpResponse(
          null,
          HttpStatus.BAD_REQUEST,
          AUTH_ERRORS.INVALID_TOKEN,
        );
      }

      let user = await this.userModel.findOne({ email: payload.email });

      
      if (!user) {
        user = await this.createUserFromGoogleProfile({
          email: payload.email,
          firstName: payload.given_name,
          lastName: payload.family_name,
          family_name: payload.family_name,
          picture: payload.picture,
        }) as any;
      }

      // At this point, user is guaranteed to exist
      const userDoc = user as UserDocument;
      const isAccountApproved = await this.isAccountApproved(userDoc);

      // Note: User schema doesn't have isDeleted property, removing this check
      // if (user.isDeleted) {
      //   return SerializeHttpResponse(
      //     null,
      //     HttpStatus.UNAUTHORIZED,
      //     AUTH_ERRORS.ACCOUNT_DELETED,
      //   );
      // }

      // Ensure email is verified for Google users
      if (!userDoc.emailVerified) {
        await this.userModel.updateOne(
          { email: payload.email },
          { $set: { emailVerified: true } },
        );
        userDoc.emailVerified = true;
      }

      const loginData = await this.loginUser(userDoc, isAccountApproved);
      
      return SerializeHttpResponse(
        {...loginData},
        HttpStatus.OK,
        AUTH_SUCCESS.ACCOUNT_LOGIN,
      );
    } catch (err) {
      console.error(err);
      return SerializeHttpResponse(
        null,
        HttpStatus.INTERNAL_SERVER_ERROR,
        AUTH_ERRORS.ACCOUNT_LOGIN,
      );
    }
  }

  private async isAccountApproved(user: UserDocument): Promise<boolean> {
    if (!user) return false;
    
    // For now, all users are approved by default
    // You can add custom logic here based on your business requirements
    return true;
  }

  private async loginUser(user: UserDocument, isAccountApproved: boolean) {
    if (!isAccountApproved) {
      return SerializeHttpResponse(
        null,
        HttpStatus.UNAUTHORIZED,
        AUTH_ERRORS.INCORRECT_CREDENTIALS,
      );
    }

    const token = await this.generateToken(
      (user._id as any).toString(),
      user.email,
      DEFAULT_TOKEN_VALIDITY,
      TOKEN_TYPES.SIGNIN_TOKEN
    );

    return { token, user: user.toJSON() };
  }

  private generateToken(
    userId: string,
    email: string,
    expiresIn: string,
    type: TOKEN_TYPES
  ) {
    const payload = { sub: userId, email, type };
    const secret = this.configService.get<string>(CONFIG.JWT_SECRET);

    return this.jwtService.sign(payload, { secret, expiresIn });
  }

  private async createUserFromGoogleProfile(payload: {
    email: string;
    firstName?: string;
    lastName?: string;
    family_name?: string;
    picture?: string;
  }): Promise<UserDocument> {
    // Extract name parts - ensure we always have valid names
    const firstName = payload.firstName || 'User';
    const lastName = payload.lastName || payload.family_name || 'User'; // Default to 'User' if empty
    
    // Generate a random password for Google users (they won't use it)
    const randomPassword = Math.random().toString(36).slice(-12);

    const newUser = await this.userModel.create({
      firstName: firstName,
      lastName: lastName,
      email: payload.email.toLowerCase(),
      password: randomPassword, 
      emailVerified: true, // Google emails are pre-verified
      isSubscribed: false,
      isOnboardingComplete: false,
      userImage: payload.picture || '', 
      userRole: "", 
    });

    return newUser;
  }
}