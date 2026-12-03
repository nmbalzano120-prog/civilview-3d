import type Anthropic from '@anthropic-ai/sdk';
import { ACCURATE_MODEL, TruncatedError, type ExtractInput, type Extractor } from '../extraction/extract';

/**
 * A test-only Extractor that reads through the Claude API (build Q13), so agents can score reads
 * unattended. It sends exactly what the app sends: the same prompt and crops, to the model Accurate
 * mode uses (Q20). The app itself never imports it.
 *
 * No fallback model: a read answered by another model would score the wrong model, so a refusal is
 * recorded as a failed read.
 */
export type MessagesClient = Pick<Anthropic, 'messages'>;

export class ReadRefusedError extends Error {
  constructor(public category: string | null) {
    super(`The read was declined${category ? ` (${category})` : ''}.`);
    this.name = 'ReadRefusedError';
  }
}

/** Effort for scoring reads: set explicitly, never lowered to save time or tokens. */
export const SCORING_EFFORT = 'high';

async function imageBlock(b: Blob): Promise<Anthropic.ImageBlockParam> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const data = btoa(bin);
  return { type: 'image', source: { type: 'base64', media_type: (b.type || 'image/png') as 'image/png', data } };
}

export function apiExtractor(client: MessagesClient, opts: { onUsage?: (u: Anthropic.Usage) => void } = {}): Extractor {
  return {
    available: async () => true,
    maxImages: async () => null,
    async run(prompt: string, input: ExtractInput, onText?: (t: string) => void, signal?: AbortSignal) {
      if (input.mode !== 'accurate') throw new Error('Scoring reads run in Accurate mode only: scores must describe what the app does in Accurate.');
      const content: Anthropic.ContentBlockParam[] = [...(await Promise.all(input.images.map(imageBlock))), { type: 'text', text: prompt }];
      const stream = client.messages.stream(
        {
          model: ACCURATE_MODEL,
          max_tokens: 64000,
          thinking: { type: 'adaptive' },
          output_config: { effort: SCORING_EFFORT },
          messages: [{ role: 'user', content }],
        },
        { signal },
      );
      if (onText) stream.on('text', (_delta, snapshot) => onText(snapshot));
      const message = await stream.finalMessage();
      opts.onUsage?.(message.usage);
      if (message.stop_reason === 'refusal') throw new ReadRefusedError((message as { stop_details?: { category?: string | null } }).stop_details?.category ?? null);
      if (message.stop_reason === 'max_tokens') throw new TruncatedError();
      return message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    },
  };
}
