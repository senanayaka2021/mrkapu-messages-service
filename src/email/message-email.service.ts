import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DirectMessage } from '../messages/direct-message.entity';
import {
  UserRef,
  UserRefDocument,
} from '../shared/membership/membership-guard.service';
import { langOf, newMessageEmail } from './message-email-copy';
import { MessageEmailLog } from './message-email-log.entity';

// At most one email per sender and recipient in this time.
export const EMAIL_GAP_MS = 6 * 60 * 60 * 1000;
const SEND_TIMEOUT_MS = 5000;

export type NewMessageEmail = {
  messageId: string;
  senderId: string;
  senderName: string | null;
  recipientId: string;
};

// Emails a member when someone messages them, so they come back even
// without the app or browser notifications. One email per chat until they
// read it: none while an earlier message from the same sender is still
// unread, and none within EMAIL_GAP_MS of the last one.
//
// EMAIL_PROVIDER picks the sender: resend (default, what every other MrKapu
// email uses) or ses (needs SES production access on this AWS account).
@Injectable()
export class MessageEmailService {
  private readonly logger = new Logger(MessageEmailService.name);

  constructor(
    @InjectModel(DirectMessage.name)
    private readonly messages: Model<DirectMessage>,
    @InjectModel(UserRef.name)
    private readonly users: Model<UserRefDocument>,
    @InjectModel(MessageEmailLog.name)
    private readonly log: Model<MessageEmailLog>,
  ) {}

  // Never throws: an email failure must not fail the message send.
  async notifyNewMessage(m: NewMessageEmail): Promise<'sent' | 'skipped'> {
    try {
      if (!this.configured()) return 'skipped';
      if (!Types.ObjectId.isValid(m.recipientId)) return 'skipped';

      const olderUnread = await this.messages
        .exists({
          _id: { $ne: m.messageId },
          senderId: m.senderId,
          recipientId: m.recipientId,
          readAt: { $exists: false },
          deletedAt: { $exists: false },
        })
        .exec();
      if (olderUnread) return 'skipped';

      const user = await this.users
        .findById(m.recipientId)
        .select('email preferredLanguage')
        .lean()
        .exec();
      const to = typeof user?.email === 'string' ? user.email.trim() : '';
      if (!to.includes('@')) return 'skipped';

      const key = `${m.senderId}:${m.recipientId}`;
      const now = new Date();
      if (!(await this.claim(key, now))) return 'skipped';

      const mail = newMessageEmail(langOf(user?.preferredLanguage), m.senderId, m.senderName);
      try {
        await this.send(to, mail.subject, mail.html, mail.text);
      } catch (err) {
        // Let the next message try again.
        await this.log.deleteOne({ _id: key, sentAt: now }).exec();
        throw err;
      }
      return 'sent';
    } catch (err) {
      this.logger.error(`Email for message ${m.messageId} failed: ${(err as Error).message}`);
      return 'skipped';
    }
  }

  // Records this email unless one went to the same pair within EMAIL_GAP_MS.
  // A recent row makes the upsert insert a second _id, which fails.
  private async claim(key: string, now: Date): Promise<boolean> {
    try {
      await this.log
        .updateOne(
          { _id: key, sentAt: { $lte: new Date(now.getTime() - EMAIL_GAP_MS) } },
          { $set: { sentAt: now, expiresAt: new Date(now.getTime() + EMAIL_GAP_MS) } },
          { upsert: true },
        )
        .exec();
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return false;
      throw err;
    }
  }

  private provider(): 'resend' | 'ses' {
    return process.env.EMAIL_PROVIDER === 'ses' ? 'ses' : 'resend';
  }

  private configured(): boolean {
    if (this.provider() === 'ses') return true;
    if (process.env.RESEND_API_KEY) return true;
    this.logger.warn('RESEND_API_KEY not set — message emails are off');
    return false;
  }

  private from(): string {
    return process.env.EMAIL_FROM_ADDRESS || 'MrKapu <noreply@mrkapu.com>';
  }

  private async send(to: string, subject: string, html: string, text: string) {
    if (this.provider() === 'ses') {
      const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
      const client = new SESv2Client({
        region: process.env.AWS_SES_REGION || process.env.AWS_REGION || 'ap-southeast-1',
      });
      await client.send(
        new SendEmailCommand({
          FromEmailAddress: this.from(),
          Destination: { ToAddresses: [to] },
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: 'UTF-8' },
              Body: {
                Html: { Data: html, Charset: 'UTF-8' },
                Text: { Data: text, Charset: 'UTF-8' },
              },
            },
          },
        }),
        { abortSignal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
      );
      return;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.from(), to, subject, html, text }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Resend send failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    }
  }
}
