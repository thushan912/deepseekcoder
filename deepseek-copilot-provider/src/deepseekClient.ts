import * as vscode from 'vscode';

const DEEPSEEK_BASE_URL = 'https://api.deepseek.com/chat/completions';

/**
 * Roles accepted by the DeepSeek API.
 */
export type DeepSeekRole = 'system' | 'user' | 'assistant';

/**
 * A single message in the DeepSeek chat format.
 */
export interface DeepSeekMessage {
    role: DeepSeekRole;
    content: string;
}

/**
 * A streaming delta chunk from DeepSeek's SSE response.
 */
export interface DeepSeekChunk {
    content: string;
    finishReason: string | null;
}

/**
 * Error thrown for DeepSeek API failures, categorized for UI handling.
 */
export class DeepSeekError extends Error {
    constructor(
        message: string,
        public readonly code: 'missing_key' | 'invalid_key' | 'rate_limit' | 'network' | 'api_error',
        public readonly statusCode?: number,
    ) {
        super(message);
        this.name = 'DeepSeekError';
    }
}

/**
 * Stream chat completions from the DeepSeek API using Server-Sent Events.
 *
 * @param model       - The model identifier (e.g. "deepseek-chat", "deepseek-reasoner")
 * @param messages    - Ordered array of chat messages
 * @param apiKey      - DeepSeek API key
 * @param cancellation - VS Code cancellation token for aborting in-flight requests
 * @returns           - An async iterable of text chunks as they arrive
 */
export async function* streamChat(
    model: string,
    messages: DeepSeekMessage[],
    apiKey: string,
    cancellation: vscode.CancellationToken,
): AsyncIterable<DeepSeekChunk> {
    const abortController = new AbortController();

    const onCancel = cancellation.onCancellationRequested(() => {
        abortController.abort();
    });

    let response: Response;
    try {
        response = await fetch(DEEPSEEK_BASE_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
                Accept: 'text/event-stream',
            },
            body: JSON.stringify({
                model,
                messages,
                stream: true,
            }),
            signal: abortController.signal,
        });
    } catch (err: unknown) {
        onCancel.dispose();
        if (abortController.signal.aborted) {
            return; // Cancellation is not an error
        }
        throw new DeepSeekError(
            `Network error: could not reach DeepSeek API. ${err instanceof Error ? err.message : String(err)}`,
            'network',
        );
    }

    onCancel.dispose();

    if (response.status === 401) {
        throw new DeepSeekError(
            'Invalid API key. Use "DeepSeek: Set API Key" to update your key.',
            'invalid_key',
            401,
        );
    }

    if (response.status === 429) {
        throw new DeepSeekError(
            'Rate limited by DeepSeek API. Please wait and try again.',
            'rate_limit',
            429,
        );
    }

    if (!response.ok) {
        let body = '';
        try {
            body = await response.text();
        } catch {
            // ignore body read failures
        }
        throw new DeepSeekError(
            `DeepSeek API error (${response.status}): ${body || response.statusText}`,
            'api_error',
            response.status,
        );
    }

    if (!response.body) {
        throw new DeepSeekError(
            'DeepSeek API returned an empty response body.',
            'api_error',
        );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
        while (true) {
            if (cancellation.isCancellationRequested) {
                reader.cancel();
                return;
            }

            const { done, value } = await reader.read();
            if (done) {
                break;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            // Keep the last (potentially incomplete) line in the buffer
            buffer = lines.pop() ?? '';

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || !trimmed.startsWith('data:')) {
                    continue;
                }

                const data = trimmed.slice(5).trim();
                if (data === '[DONE]') {
                    return;
                }

                try {
                    const parsed = JSON.parse(data);
                    const choice = parsed.choices?.[0];
                    if (!choice) {
                        continue;
                    }

                    const delta = choice.delta;
                    const content: string = delta?.content ?? '';
                    const finishReason: string | null = choice.finish_reason ?? null;

                    if (content || finishReason) {
                        yield { content, finishReason };
                    }
                } catch {
                    // Skip malformed JSON lines
                }
            }
        }
    } finally {
        reader.releaseLock();
    }
}

/**
 * Send a non-streaming test request to verify the API key works.
 */
export async function testApiConnection(apiKey: string): Promise<void> {
    const response = await fetch(DEEPSEEK_BASE_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [{ role: 'user', content: 'Hi' }],
            max_tokens: 1,
            stream: false,
        }),
    });

    if (response.status === 401) {
        throw new DeepSeekError(
            'Invalid API key. Use "DeepSeek: Set API Key" to update your key.',
            'invalid_key',
            401,
        );
    }

    if (response.status === 429) {
        throw new DeepSeekError(
            'Rate limited by DeepSeek API. Please wait and try again.',
            'rate_limit',
            429,
        );
    }

    if (!response.ok) {
        let body = '';
        try {
            body = await response.text();
        } catch {
            // ignore
        }
        throw new DeepSeekError(
            `DeepSeek API error (${response.status}): ${body || response.statusText}`,
            'api_error',
            response.status,
        );
    }

    // Connection is valid — response body is irrelevant
}
