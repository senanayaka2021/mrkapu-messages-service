import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class DirectMessage {
  @Prop({ required: true, index: true })
  senderId!: string;

  @Prop({ required: true, index: true })
  recipientId!: string;

  @Prop({ required: true, trim: true })
  text!: string;

  @Prop()
  readAt?: Date;

  // Set when the sender deleted it. The text is erased then; the empty row
  // stays so the two people still count as having a conversation.
  @Prop()
  deletedAt?: Date;
}

export const DirectMessageSchema = SchemaFactory.createForClass(DirectMessage);
