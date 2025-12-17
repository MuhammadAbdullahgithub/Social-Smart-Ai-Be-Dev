import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import {
  UserSuccessMessages,
  UserErrorMessages,
} from 'src/constants/api-response/user.response';
import { User, UserDocument } from './user.schema';
import { UserOnboarding, UserOnboardingDocument } from './user-onboarding.schema';
import { Subscription, SubscriptionDocument } from '../stripe/subscription.schema';
import { Injectable, HttpStatus, UnauthorizedException } from '@nestjs/common';
import {
  createHashPassword,
  comparePassword,
  generatePassword,
} from 'src/utils/auth.util';
import { SerializeHttpResponse } from 'src/utils/serializer';
import { CreateUserDto, UpdateUserDto, UpdateNameDto, ChangeEmailRequestDto, ChangePasswordRequestDto, SetNewPasswordDto, VerifyOtpWithFlagDto } from './dto/user.dto';
import { CompleteOnboardingDto, UpdateOnboardingDto } from './dto/onboarding.dto';
import { USER_STATUS } from 'src/constants/user.constant';
import { MediaService } from '../media/media.service';
import { FOLDER_NAME } from 'src/constants/media.constant';
import { SESMailService } from '../email/ses-email.service';
import { ITemplates } from 'src/types/templates.type';
import { OtpService } from '../auth/otp.service';
import { OTP_TYPE } from 'src/types/otp.type';
import { EMAIL_SUBJECT } from 'src/types/email.type';

@Injectable()
export class UserService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserOnboarding.name) private readonly userOnboardingModel: Model<UserOnboardingDocument>,
    @InjectModel(Subscription.name) private readonly subscriptionModel: Model<SubscriptionDocument>,
    private readonly mediaService: MediaService,
    private readonly sesEmailService: SESMailService,
    private readonly otpService: OtpService
  ) {}

  async create(createUserDto: CreateUserDto, file: Express.Multer.File) {
    const existingUser = await this.userModel.findOne({
      email: createUserDto.email.toLowerCase(),
    });

    if (existingUser) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        UserErrorMessages.ALREADY_EXISTS
      );
    }

    const password = generatePassword();
    const hashedPassword = await createHashPassword(password);
    const payload: any = {
      ...createUserDto,
      password: hashedPassword,
      status: USER_STATUS.ACTIVE,
    };

    const user = await this.userModel.create(payload);

    const emailPayload = {
      email: user.email,
      invitedUserName:  `${user.firstName} ${user.lastName}`,
      password: password,
      userRole: user.userRole?.toLowerCase(),
    };

    await this.sendOnBoardingEmail(emailPayload);

    return SerializeHttpResponse(
      user,
      HttpStatus.CREATED,
      UserSuccessMessages.CREATED
    );
  }

  async sendOnBoardingEmail(payload: {
    email: string;
    invitedUserName: string;
    password: string;
  }) {
    const template = await this.sesEmailService.loadTemplate(
      ITemplates.NEW_USER,
      payload
    );

    const subject = 'Welcome to "Platform Name"';
    await this.sesEmailService.sendEmailLegacy(payload.email, subject, template);
  }

  async findAll() {
    const users = await this.userModel.find().select('-password');
    return SerializeHttpResponse(
      users,
      HttpStatus.OK,
      UserSuccessMessages.RETRIEVED_ALL
    );
  }

  async findAllUsers(organizationId: string) {
    const users = await this.userModel
      .find({ organization: new Types.ObjectId(organizationId) })
      .select('-password');

    return SerializeHttpResponse(
      users,
      HttpStatus.OK,
      UserSuccessMessages.RETRIEVED_ALL
    );
  }

  async findOne(id: string) {
    const pipeline = [
      {
        $match: { _id: new Types.ObjectId(id) }
      },
      {
        $lookup: {
          from: 'subscriptions',
          localField: '_id',
          foreignField: 'userId',
          as: 'subscription'
        }
      },
      {
        $lookup: {
          from: 'useronboardings',
          localField: '_id',
          foreignField: 'userId',
          as: 'onboarding'
        }
      },
      {
        $addFields: {
          subscription: {
            $cond: {
              if: { $eq: ['$isSubscribed', true] },
              then: { $arrayElemAt: ['$subscription', 0] },
              else: null
            }
          },
          onboarding: {
            $cond: {
              if: { $eq: ['$isOnboardingComplete', true] },
              then: { $arrayElemAt: ['$onboarding', 0] },
              else: null
            }
          }
        }
      },
      {
        $project: {
          _id: 1,
          firstName: 1,
          lastName: 1,
          email: 1,
          emailVerified: 1,
          userRole: 1,
          userImage: 1,
          isOnboardingComplete: 1,
          stripeCustomerId: 1,
          isSubscribed: 1,
          status: 1,
          createdAt: 1,
          updatedAt: 1,
          subscription: 1,
          onboarding: 1
        }
      }
    ];

    const result = await this.userModel.aggregate(pipeline);

    if (!result || result.length === 0) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    const userData = result[0];

    return SerializeHttpResponse(
      userData,
      HttpStatus.OK,
      UserSuccessMessages.RETRIEVED
    );
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    file: Express.Multer.File
  ) {
    const user = await this.userModel.findById(id);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    const payload: any = { ...updateUserDto };

    if (updateUserDto.password) {
      payload.password = await createHashPassword(updateUserDto.password);
    }

    if (file) {
      const folder = `${FOLDER_NAME.PROFILE}/${user.email}`;
      const resp = await this.mediaService.uploadFile(folder, file);
      payload.avatar = resp?.url || '';
    }

    const updatedUser = await this.userModel
      .findByIdAndUpdate(id, payload, { new: true })
      .select('-password');

    return SerializeHttpResponse(
      updatedUser,
      HttpStatus.OK,
      UserSuccessMessages.UPDATED
    );
  }

  async remove(id: string) {
    const user = await this.userModel.findById(id);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    await this.userModel.findByIdAndDelete(id);

    return SerializeHttpResponse(
      null,
      HttpStatus.OK,
      UserSuccessMessages.DELETED
    );
  }

 

  async changeUserImage(userId: string, file: Express.Multer.File) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    if (!file) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'Image file is required'
      );
    }

    try {
      const folder = `${FOLDER_NAME.PROFILE}/${user.email}`;
      const resp = await this.mediaService.uploadFile(folder, file);
      
      if (!resp?.url) {
        return SerializeHttpResponse(
          null,
          HttpStatus.INTERNAL_SERVER_ERROR,
          'Failed to upload image'
        );
      }

      user.userImage = resp.url;
      await user.save();

      return SerializeHttpResponse(
        user,
        HttpStatus.OK,
        'Profile image updated successfully'
      );
    } catch (error) {
      return SerializeHttpResponse(
        null,
        HttpStatus.INTERNAL_SERVER_ERROR,
        'Failed to upload image'
      );
    }
  }

  async updateProfile(userId: string, updateUserDto: UpdateUserDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    const payload: any = { ...updateUserDto };

    if (updateUserDto.password) {
      payload.password = await createHashPassword(updateUserDto.password);
    }

    const updatedUser = await this.userModel
      .findByIdAndUpdate(userId, payload, { new: true })
      .select('-password');

    return SerializeHttpResponse(
      updatedUser,
      HttpStatus.OK,
      UserSuccessMessages.UPDATED
    );
  }


  async completeOnboarding(userId: string, onboardingData: CompleteOnboardingDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    if (onboardingData.goals.length > 3) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'Maximum 3 goals allowed'
      );
    }

    // Save userRole to user collection
    user.userRole = onboardingData.role;
    user.isOnboardingComplete = true;
    await user.save();

      const onboardingPayload = {
        userId: new Types.ObjectId(userId),
        userRole: onboardingData.role,
        niche: onboardingData.niche,
        goals: onboardingData.goals,
        platforms: onboardingData.platforms,
        postingFrequency: onboardingData.frequency,
        instagramUrl: onboardingData.instagramUrl,
        tiktokUrl: onboardingData.tiktokUrl,
        websiteUrl: onboardingData.websiteUrl,
        locationLink: onboardingData.locationLink,
        brandVoice: onboardingData.brandVoice,
      };

    await this.userOnboardingModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      onboardingPayload,
      { upsert: true, new: true }
    );

    return SerializeHttpResponse(
      user,
      HttpStatus.OK,
      'Onboarding completed successfully'
    );
  }

  async getOnboardingStatus(userId: string) {
    const user = await this.userModel.findById(userId).select('-password');

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    return SerializeHttpResponse(
      { isOnboardingComplete: user.isOnboardingComplete },
      HttpStatus.OK,
      'Onboarding status retrieved successfully'
    );
  }

  async updateOnboarding(userId: string, updateData: UpdateOnboardingDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    if (updateData.goals && updateData.goals.length > 3) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'Maximum 3 goals allowed'
      );
    }

    const onboardingUpdatePayload: any = {};
    
    if (updateData.niche) onboardingUpdatePayload.niche = updateData.niche;
    if (updateData.goals) onboardingUpdatePayload.goals = updateData.goals;
    if (updateData.platforms) onboardingUpdatePayload.platforms = updateData.platforms;
    if (updateData.frequency) onboardingUpdatePayload.postingFrequency = updateData.frequency;
    if (updateData.instagramUrl !== undefined) onboardingUpdatePayload.instagramUrl = updateData.instagramUrl;
    if (updateData.tiktokUrl !== undefined) onboardingUpdatePayload.tiktokUrl = updateData.tiktokUrl;
    if (updateData.websiteUrl !== undefined) onboardingUpdatePayload.websiteUrl = updateData.websiteUrl;
    if (updateData.locationLink !== undefined) onboardingUpdatePayload.locationLink = updateData.locationLink;
    if (updateData.brandVoice !== undefined) onboardingUpdatePayload.brandVoice = updateData.brandVoice;
    if (updateData.role !== undefined) onboardingUpdatePayload.userRole = updateData.role;

    // Update or create onboarding record
    const updatedOnboarding = await this.userOnboardingModel.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      {
        ...onboardingUpdatePayload,
        userId: new Types.ObjectId(userId)
      },
      { upsert: true, new: true }
    );

    await this.userModel.findByIdAndUpdate(userId, { userRole: updateData.role }, { new: true });

    return SerializeHttpResponse(
      updatedOnboarding,
      HttpStatus.OK,
      'Onboarding updated successfully'
    );
  }

  async updateName(userId: string, updateNameDto: UpdateNameDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    const updatedUser = await this.userModel
      .findByIdAndUpdate(
        userId,
        {
          firstName: updateNameDto.firstName,
          lastName: updateNameDto.lastName,
        },
        { new: true }
      )
      .select('-password');

    return SerializeHttpResponse(
      updatedUser,
      HttpStatus.OK,
      'Name updated successfully'
    );
  }

  async changeEmailRequest(userId: string, changeEmailDto: ChangeEmailRequestDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    // Check if new email is the same as current email
    if (user.email.toLowerCase() === changeEmailDto.newEmail.toLowerCase()) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'You are already using this email'
      );
    }

    // Check if new email is already in use by another user
    const existingUser = await this.userModel.findOne({
      email: changeEmailDto.newEmail.toLowerCase(),
      _id: { $ne: userId }
    });

    if (existingUser) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'Email is already in use'
      );
    }

    // Generate OTP for email change
    const otpData = { email: user.email.toLowerCase() };
    
    return await this.otpService.generateOTP(
      otpData,
      OTP_TYPE.CHANGE_EMAIL,
      EMAIL_SUBJECT.EMAIL_VERIFICATION_OTP
    );
  }

  async changePasswordRequest(changePasswordDto: ChangePasswordRequestDto) {
    const user = await this.userModel.findOne({
      email: changePasswordDto.email.toLowerCase(),
    });

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        'User not found with this email'
      );
    }

    // Generate OTP for password change
    const otpData = { email: user.email.toLowerCase() };
    
    return await this.otpService.generateOTP(
      otpData,
      OTP_TYPE.CHANGE_PASSWORD,
      EMAIL_SUBJECT.FORGOT_PASSWORD_OTP
    );
  }

  async setNewPassword(userId: string, setNewPasswordDto: SetNewPasswordDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    // Validate password confirmation
    if (setNewPasswordDto.newPassword !== setNewPasswordDto.confirmPassword) {
      return SerializeHttpResponse(
        null,
        HttpStatus.BAD_REQUEST,
        'Passwords do not match'
      );
    }

    // Hash the new password
    const hashedPassword = await createHashPassword(setNewPasswordDto.newPassword);
    
    // Update password
    const updatedUser = await this.userModel
      .findByIdAndUpdate(
        userId,
        { password: hashedPassword },
        { new: true }
      )
      .select('-password');

    return SerializeHttpResponse(
      updatedUser,
      HttpStatus.OK,
      'Password changed successfully'
    );
  }

  async verifyOtpWithFlag(userId: string, verifyOtpDto: VerifyOtpWithFlagDto) {
    const user = await this.userModel.findById(userId);

    if (!user) {
      return SerializeHttpResponse(
        null,
        HttpStatus.NOT_FOUND,
        UserErrorMessages.NOT_FOUND
      );
    }

    // Verify OTP using the existing OTP service
    const otpVerification = await this.otpService.verifyUnifiedOtp({
      email: verifyOtpDto.email,
      otp: verifyOtpDto.otp,
      otpType: verifyOtpDto.otpType
    });

    if (otpVerification.status !== HttpStatus.OK) {
      return otpVerification;
    }

    // Handle different OTP types with additional data
    if (verifyOtpDto.otpType === OTP_TYPE.CHANGE_EMAIL && verifyOtpDto.additionalData?.newEmail) {
      // Update email
      const updatedUser = await this.userModel
        .findByIdAndUpdate(
          userId,
          { email: verifyOtpDto.additionalData.newEmail.toLowerCase() },
          { new: true }
        )
        .select('-password');

      return SerializeHttpResponse(
        updatedUser,
        HttpStatus.OK,
        'Email changed successfully'
      );
    }

    if (verifyOtpDto.otpType === OTP_TYPE.CHANGE_PASSWORD) {
      // For password change, just verify OTP and return success
      // The actual password change will be handled by setNewPassword endpoint
      return SerializeHttpResponse(
        true,
        HttpStatus.OK,
        'OTP verified successfully. You can now set your new password.'
      );
    }

    return SerializeHttpResponse(
      true,
      HttpStatus.OK,
      'OTP verified successfully'
    );
  }
}
