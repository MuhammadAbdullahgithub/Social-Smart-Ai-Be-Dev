import * as fs from 'fs';
import * as path from 'path';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import * as Handlebars from 'handlebars';
import { ConfigService } from '@nestjs/config';
import { Injectable, Logger } from '@nestjs/common';

import { CONFIG } from 'src/constants/config.constant';
import { SendEmailDto } from './dto/send-email.dto';

@Injectable()
export class SESMailService {
  private readonly logger = new Logger(SESMailService.name);
  private readonly sesClient: SESClient;

  constructor(private readonly configService: ConfigService) {
    const region = this.configService.get<string>(CONFIG.AWS_REGION);
    const accessKeyId = this.configService.get<string>(
      CONFIG.AWS_ACCESS_KEY_ID,
    );
    const secretAccessKey = this.configService.get<string>(
      CONFIG.AWS_SECRET_ACCESS_KEY,
    );

    if (!region || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'AWS SES configuration is not complete. Please check AWS_REGION, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.',
      );
    }

    this.sesClient = new SESClient({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  loadTemplate(templateName: string, context: Record<string, any>) {
    const templatePath = this.configService.get<string>(CONFIG.TEMPLATES_PATH);
    const filePath = path.resolve(`src/${templatePath}/${templateName}.hbs`);
    const templateSource = fs.readFileSync(filePath, 'utf-8');
    const template = Handlebars.compile(templateSource);
    return template(context);
  }

  async sendEmail(email: SendEmailDto) {
    const sender = this.configService.get<string>(CONFIG.SES_SENDER);

    if (!sender || !sender.includes('@')) {
      throw new Error(
        `Invalid SES_SENDER configuration. Please set a valid email address in SES_SENDER environment variable. Current value: ${sender}`,
      );
    }

    const command = new SendEmailCommand({
      Source: sender,
      Destination: {
        ToAddresses: [email.to],
      },
      Message: {
        Subject: {
          Data: email.subject,
          Charset: 'UTF-8',
        },
        Body: {
          Html: {
            Data: email.html,
            Charset: 'UTF-8',
          },
        },
      },
    });

    try {
      const result = await this.sesClient.send(command);
      return result;
    } catch (error) {
      this.logger.error('Error sending email via SES:', error);
      throw error;
    }
  }

  // Backward compatibility method
  async sendEmailLegacy(
    to: string,
    subject: string,
    bodyHtml = '',
    bodyText?: string
  ) {
    const emailDto: SendEmailDto = {
      to,
      subject,
      html: bodyHtml,
    };
    return this.sendEmail(emailDto);
  }
}
