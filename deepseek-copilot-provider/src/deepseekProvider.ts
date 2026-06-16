import * as vscode from 'vscode';
import { getApiKey } from './secrets';
import { streamChat, DeepSeekError, DeepSeekMessage } from './deepseekClient';

// ---------------------------------------------------------------------------
// Model descriptors
// ---------------------------------------------------------------------------

interface ModelInfo extends vscode.LanguageModelChatInformation {
    readonly vendor: string;
}

const MODELS: Record<string, ModelInfo> = {
    'deepseek-chat': {
        vendor: 'DeepSeek',
        id: 'deepseek-chat',
        name: 'DeepSeek Chat',
        family: 'deepseek',
        version: '1.0.0',
        maxInputTokens: 131_072,
        maxOutputTokens: 8_192,
        capabilities: {
            toolCalling: false,
            imageInput: false,
        },
        tooltip: 'DeepSeek general-purpose chat model — fast, affordable, 128K context.',
        detail: 'DeepSeek Chat',
    },
    'deepseek-reasoner': {
        vendor: 'DeepSeek',
        id: 'deepseek-reasoner',
        name: 'DeepSeek Reasoner',
        family: 'deepseek',
        version: '1.0.0',
        maxInputTokens: 131_072,
        maxOutputTokens: 8_192,
        capabilities: {
            toolCalling: false,
            imageInput: false,
        },
        tooltip: 'DeepSeek advanced reasoning model — chain-of-thought, 128K context.',
        detail: 'DeepSeek Reasoner',
    },
};

// ---------------------------------------------------------------------------
// Provider implementation
// ---------------------------------------------------------------------------

/**
 * VS Code Language Model Chat Provider for DeepSeek models.
 *
 * Registered via `vscode.lm.registerLanguageModelChatProvider` so DeepSeek
 * appears inside the Copilot Chat model picker.
 */
export class DeepSeekChatProvider implements vscode.LanguageModelChatProvider<ModelInfo> {
    constructor(private readonly context: vscode.ExtensionContext) {}

    /**
     * Provide the list of available DeepSeek models to VS Code.
     */
    async provideLanguageModelChatInformation(
        options: vscode.PrepareLanguageModelChatModelOptions,
        _token: vscode.CancellationToken,
    ): Promise<ModelInfo[]> {
        console.log('[DeepSeekCoder] provideLanguageModelChatInformation called. silent:', options.silent);
        // Always return both models. The API key is checked later when a
        // response is actually requested, at which point we can prompt.
        const models = Object.values(MODELS);
        console.log('[DeepSeekCoder] Returning', models.length, 'models:', models.map(m => m.id));
        return models;
    }

    /**
     * Handle a chat request from VS Code (Copilot Chat).
     *
     * Streams response chunks from the DeepSeek API via the `progress` callback.
     */
    async provideLanguageModelChatResponse(
        model: ModelInfo,
        messages: readonly vscode.LanguageModelChatRequestMessage[],
        _options: vscode.ProvideLanguageModelChatResponseOptions,
        progress: vscode.Progress<vscode.LanguageModelResponsePart>,
        token: vscode.CancellationToken,
    ): Promise<void> {
        // -------- Ensure API key is available --------
        const apiKey = await getApiKey(this.context);
        if (!apiKey) {
            const setNow = await vscode.window.showWarningMessage(
                'DeepSeek API key is required to use DeepSeek models. Set one now?',
                'Set API Key',
                'Cancel',
            );

            if (setNow === 'Set API Key') {
                await vscode.commands.executeCommand('deepseek.setApiKey');
            }
            throw vscode.LanguageModelError.NotFound(
                'DeepSeek API key not configured. Use "DeepSeek: Set API Key" to configure.',
            );
        }

        // -------- Map VS Code messages to DeepSeek format --------
        const deepseekMessages: DeepSeekMessage[] = [];
        for (const msg of messages) {
            deepseekMessages.push({
                role: mapRole(msg.role),
                content: contentAsString(msg),
            });
        }

        // -------- Stream from DeepSeek API --------
        try {
            for await (const chunk of streamChat(model.id, deepseekMessages, apiKey, token)) {
                if (chunk.content) {
                    progress.report(new vscode.LanguageModelTextPart(chunk.content));
                }
            }
        } catch (err: unknown) {
            if (err instanceof DeepSeekError) {
                throw mapDeepSeekError(err);
            }
            throw err;
        }
    }

    /**
     * Provide approximate token count for a given text or message.
     *
     * Uses a rough heuristic (~4 chars/token, ~0.75 words/token) since
     * DeepSeek doesn't expose a standalone tokenizer endpoint.
     */
    async provideTokenCount(
        _model: ModelInfo,
        text: string | vscode.LanguageModelChatRequestMessage,
        _token: vscode.CancellationToken,
    ): Promise<number> {
        const content = typeof text === 'string' ? text : contentAsString(text);
        // Rough approximation: ~4 characters per token for English text.
        return Math.max(1, Math.ceil(content.length / 4));
    }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapRole(role: vscode.LanguageModelChatMessageRole): 'system' | 'user' | 'assistant' {
    switch (role) {
        case vscode.LanguageModelChatMessageRole.User:
            return 'user';
        case vscode.LanguageModelChatMessageRole.Assistant:
            return 'assistant';
        default:
            return 'user';
    }
}

/**
 * Extract a plain-text representation from a chat request message.
 * Handles both string content and the heterogeneous part array.
 */
function contentAsString(msg: vscode.LanguageModelChatRequestMessage): string {
    if (!msg.content || msg.content.length === 0) {
        return '';
    }

    return msg.content
        .map((part: unknown) => {
            if (part instanceof vscode.LanguageModelTextPart) {
                return part.value;
            }
            // For unknown parts, try a best-effort string conversion
            if (part && typeof part === 'object' && 'value' in part) {
                return String((part as { value: unknown }).value);
            }
            return '';
        })
        .join('');
}

/**
 * Convert a DeepSeek client error into the appropriate VS Code LanguageModelError.
 */
function mapDeepSeekError(err: DeepSeekError): vscode.LanguageModelError {
    switch (err.code) {
        case 'invalid_key':
            return vscode.LanguageModelError.Blocked(err.message);
        case 'rate_limit':
            return vscode.LanguageModelError.Blocked(err.message);
        case 'network':
            return vscode.LanguageModelError.Blocked(err.message);
        case 'api_error':
            return vscode.LanguageModelError.Blocked(err.message);
        default:
            return vscode.LanguageModelError.Blocked(err.message);
    }
}
