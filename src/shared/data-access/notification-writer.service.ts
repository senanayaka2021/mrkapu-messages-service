import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Notification } from '../../notifications/notification.entity';

type CreateNotificationInput = Partial<Notification>;

@Injectable()
export class NotificationWriterService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
  ) {}

  async create(data: CreateNotificationInput) {
    const doc = new this.notificationModel(data);
    return doc.save();
  }

  // The "New message" notification holds a copy of the message's text, so it
  // goes when the message is deleted. Ones written before messageId was
  // stored are matched by people, text and time.
  async removeForMessage(msg: {
    messageId: string;
    senderId: string;
    recipientId: string;
    text: string;
    sentAt: Date;
  }) {
    const about = {
      type: 'message',
      userId: msg.recipientId,
      fromUserId: msg.senderId,
    };
    const { deletedCount } = await this.notificationModel
      .deleteMany({ ...about, 'metadata.messageId': msg.messageId })
      .exec();
    if (deletedCount) return;
    const sentAt = new Date(msg.sentAt).getTime();
    await this.notificationModel
      .deleteOne({
        ...about,
        message: msg.text,
        'metadata.messageId': { $exists: false },
        createdAt: { $gte: new Date(sentAt), $lte: new Date(sentAt + 60_000) },
      })
      .exec();
  }

  async markReadByRequestId(requestId: string) {
    return this.notificationModel
      .updateMany({ requestId }, { isRead: true })
      .exec();
  }
}
