export class ContentPostDto {
  id: string;
  platform: string;
  day: string;
  title: string;
  contentType: string;
  hook: string;
  caption: string;
  hashtags: string[];
  isCompleted: boolean;
  scheduledDate: Date;
  createdAt: Date;
  updatedAt: Date;
}
