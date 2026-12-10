import { newMessageEmail, langOf } from './message-email-copy';
import { EMAIL_GAP_MS, MessageEmailService } from './message-email.service';

const q = (v: unknown) => ({ exec: async () => v, lean() { return this; }, select() { return this; } });

function setup(o: { olderUnread?: boolean; user?: unknown; claimError?: unknown; sendOk?: boolean } = {}) {
  const messages = { exists: jest.fn(() => q(o.olderUnread ? { _id: 'x' } : null)) };
  const users = { findById: jest.fn(() => q(o.user === undefined ? { email: 'a@b.lk', preferredLanguage: 'si' } : o.user)) };
  const log = {
    updateOne: jest.fn(() => ({ exec: async () => { if (o.claimError) throw o.claimError; return {}; } })),
    deleteOne: jest.fn(() => q({})),
  };
  const fetchMock = jest.fn(async () => ({ ok: o.sendOk !== false, status: o.sendOk === false ? 500 : 200, text: async () => 'boom' }));
  global.fetch = fetchMock as unknown as typeof fetch;
  const svc = new MessageEmailService(messages as never, users as never, log as never);
  return { svc, messages, users, log, fetchMock };
}

const msg = { messageId: '64b000000000000000000001', senderId: '64b0000000000000000000aa', senderName: 'Nimal P.', recipientId: '64b0000000000000000000bb' };

describe('MessageEmailService', () => {
  const env = process.env;
  beforeEach(() => { process.env = { ...env, RESEND_API_KEY: 're_test', EMAIL_PROVIDER: '' }; });
  afterAll(() => { process.env = env; });

  it('emails the recipient in their language with a link to the chat', async () => {
    const { svc, fetchMock, log } = setup();
    expect(await svc.notifyNewMessage(msg)).toBe('sent');
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.to).toBe('a@b.lk');
    expect(body.subject).toContain('Nimal P.');
    expect(body.subject).toContain('පණිවිඩයක්');
    expect(body.html).toContain(`/messages?to=${msg.senderId}&lang=si`);
    const [filter, update] = log.updateOne.mock.calls[0] as unknown as [{ _id: string }, { $set: { expiresAt: Date; sentAt: Date } }];
    expect(filter._id).toBe(`${msg.senderId}:${msg.recipientId}`);
    expect(update.$set.expiresAt.getTime() - update.$set.sentAt.getTime()).toBe(EMAIL_GAP_MS);
  });

  it('skips while an earlier message from the same sender is unread', async () => {
    const { svc, fetchMock } = setup({ olderUnread: true });
    expect(await svc.notifyNewMessage(msg)).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips within the gap (the claim hits a duplicate key)', async () => {
    const { svc, fetchMock } = setup({ claimError: { code: 11000 } });
    expect(await svc.notifyNewMessage(msg)).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips a recipient with no email, and when no provider is set up', async () => {
    expect(await setup({ user: { email: '' } }).svc.notifyNewMessage(msg)).toBe('skipped');
    expect(await setup({ user: null }).svc.notifyNewMessage(msg)).toBe('skipped');
    delete process.env.RESEND_API_KEY;
    const s = setup();
    expect(await s.svc.notifyNewMessage(msg)).toBe('skipped');
    expect(s.fetchMock).not.toHaveBeenCalled();
  });

  it('never throws, and frees the claim so the next message can try again', async () => {
    const { svc, log } = setup({ sendOk: false });
    expect(await svc.notifyNewMessage(msg)).toBe('skipped');
    expect(log.deleteOne).toHaveBeenCalled();
  });
});

describe('newMessageEmail', () => {
  it('escapes the sender name and never includes message text', () => {
    const m = newMessageEmail('en', 'abc', '<b>Evil</b> "x"');
    expect(m.html).not.toContain('<b>Evil</b>');
    expect(m.html).toContain('&lt;b&gt;Evil&lt;/b&gt;');
    expect(m.html).toContain('href="https://mrkapu.com/messages?to=abc"');
  });

  it('has wording for an unknown sender in every language', () => {
    for (const l of ['en', 'si', 'ta'] as const) {
      const m = newMessageEmail(l, 'abc', null);
      expect(m.subject).not.toMatch(/null|undefined/);
      expect(m.text).toContain('https://mrkapu.com/messages?to=abc');
    }
    expect(newMessageEmail('ta', 'abc', 'A B.').subject).toContain('A B.');
  });

  it('falls back to English for an unknown language', () => {
    expect(langOf('fr')).toBe('en');
    expect(langOf('ta')).toBe('ta');
  });
});
