import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

// When we last emailed a member about messages from one sender.
// _id is `${senderId}:${recipientId}`; the row is gone after EMAIL_GAP_MS.
@Schema({ collection: 'message_email_log', versionKey: false })
export class MessageEmailLog {
  @Prop({ type: String })
  _id!: string;

  @Prop({ required: true })
  sentAt!: Date;

  @Prop({ required: true, expires: 0 })
  expiresAt!: Date;
}

export const MessageEmailLogSchema =
  SchemaFactory.createForClass(MessageEmailLog);
