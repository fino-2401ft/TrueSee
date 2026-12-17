import { uploadImageToCloudinary } from '../../src/infrastructure/cloudinaryUpload';
import type { UploadSignature } from '../../src/infrastructure/uploadsApi';

const signature = {
  uploadUrl: 'https://upload.test/video',
  apiKey: 'key',
  timestamp: 1,
  signature: 'sig',
  publicId: 'id',
} as UploadSignature;
const file = { uri: 'file:///a.mp4', type: 'video/mp4', name: 'a.mp4' };

type Reply = { status: number; text: string } | 'error' | 'timeout';

function replyWith(reply: Reply): { form: FormData | null } {
  const sent: { form: FormData | null } = { form: null };
  class FakeRequest {
    status = 0;
    responseText = '';
    onload?: () => void;
    onerror?: () => void;
    ontimeout?: () => void;
    open = jest.fn();
    send(form: FormData): void {
      sent.form = form;
      if (reply === 'error') this.onerror?.();
      else if (reply === 'timeout') this.ontimeout?.();
      else {
        this.status = reply.status;
        this.responseText = reply.text;
        this.onload?.();
      }
    }
  }
  globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
  return sent;
}

describe('uploadImageToCloudinary', () => {
  const original = globalThis.XMLHttpRequest;
  afterEach(() => {
    globalThis.XMLHttpRequest = original;
  });

  it('returns the public URL', async () => {
    const sent = replyWith({
      status: 200,
      text: '{"secure_url":"https://cdn.test/a.mp4"}',
    });
    await expect(uploadImageToCloudinary(signature, file)).resolves.toEqual({
      ok: true,
      secureUrl: 'https://cdn.test/a.mp4',
    });
    expect(sent.form).toBeInstanceOf(FormData);
  });

  it('reports a refused file with the message from the host', async () => {
    replyWith({ status: 400, text: '{"error":{"message":"Too large"}}' });
    await expect(uploadImageToCloudinary(signature, file)).resolves.toEqual({
      ok: false,
      reason: 'rejected',
      message: 'Too large',
    });
  });

  it('treats an unreadable answer as refused', async () => {
    replyWith({ status: 502, text: '<html>' });
    await expect(
      uploadImageToCloudinary(signature, file),
    ).resolves.toMatchObject({ ok: false, reason: 'rejected' });
  });

  it.each(['error', 'timeout'] as const)(
    'reports a network problem on %s',
    async (reply) => {
      replyWith(reply);
      await expect(uploadImageToCloudinary(signature, file)).resolves.toEqual({
        ok: false,
        reason: 'network',
      });
    },
  );
});
