import { describe, it, expect } from 'vitest';
import { apiExtractor, ReadRefusedError, type MessagesClient } from '../src/scoring/apiExtractor';
import { ACCURATE_MODEL, TruncatedError } from '../src/extraction/extract';

/** A stand-in for the SDK client: records the request, streams `text`, ends with `stop`. */
function fakeClient(text: string, stop: string, extra: Record<string, unknown> = {}) {
  const sent: Record<string, unknown>[] = [];
  const client = {
    messages: {
      stream(params: Record<string, unknown>) {
        sent.push(params);
        const handlers: ((delta: string, snapshot: string) => void)[] = [];
        return {
          on(event: string, h: (delta: string, snapshot: string) => void) {
            if (event === 'text') handlers.push(h);
            return this;
          },
          async finalMessage() {
            handlers.forEach((h) => (h(text.slice(0, 5), text.slice(0, 5)), h(text.slice(5), text)));
            return { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }], stop_reason: stop, usage: { input_tokens: 1000, output_tokens: 200 }, ...extra };
          },
        };
      },
    },
  } as unknown as MessagesClient;
  return { client, sent };
}
const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });

describe('the test-only API extractor (Q13, Q20)', () => {
  it('sends the app\'s exact prompt with the crops, to the Accurate model, and returns the reply', async () => {
    const { client, sent } = fakeClient('{"model":{}}', 'end_turn');
    const got = await apiExtractor(client).run('THE PROMPT', { images: [png, png], notes: '', mode: 'accurate' });
    expect(got).toBe('{"model":{}}');
    const p = sent[0]!;
    expect(p.model).toBe(ACCURATE_MODEL);
    const content = (p.messages as { content: { type: string; text?: string; source?: { media_type: string; data: string } }[] }[])[0]!.content;
    expect(content.map((c) => c.type)).toEqual(['image', 'image', 'text']);
    expect(content[2]!.text).toBe('THE PROMPT');
    expect(content[0]!.source).toEqual({ type: 'base64', media_type: 'image/png', data: 'iVBORw==' });
  });

  it('streams the reply so far, as the app does', async () => {
    const { client } = fakeClient('{"model":{"views":[]}}', 'end_turn');
    const seen: string[] = [];
    await apiExtractor(client).run('P', { images: [], notes: '', mode: 'accurate' }, (t) => seen.push(t));
    expect(seen[seen.length - 1]).toBe('{"model":{"views":[]}}');
  });

  it('reports token use for each read', async () => {
    const { client } = fakeClient('{}', 'end_turn');
    const usage: unknown[] = [];
    await apiExtractor(client, { onUsage: (u) => usage.push(u) }).run('P', { images: [], notes: '', mode: 'accurate' });
    expect(usage).toEqual([{ input_tokens: 1000, output_tokens: 200 }]);
  });

  it('treats a cut-off reply as cut off, so the app\'s one retry applies', async () => {
    const { client } = fakeClient('{"model":', 'max_tokens');
    await expect(apiExtractor(client).run('P', { images: [], notes: '', mode: 'accurate' })).rejects.toBeInstanceOf(TruncatedError);
  });

  it('records a refusal as a failed read, never answered by another model (Q20)', async () => {
    const { client, sent } = fakeClient('', 'refusal', { stop_details: { type: 'refusal', category: 'cyber' } });
    await expect(apiExtractor(client).run('P', { images: [], notes: '', mode: 'accurate' })).rejects.toBeInstanceOf(ReadRefusedError);
    expect(sent[0]).not.toHaveProperty('fallbacks');
  });

  it('reads only in Accurate mode: scores must describe what the app does in Accurate', async () => {
    const { client } = fakeClient('{}', 'end_turn');
    await expect(apiExtractor(client).run('P', { images: [], notes: '', mode: 'fast' })).rejects.toThrow(/Accurate/);
  });
});
