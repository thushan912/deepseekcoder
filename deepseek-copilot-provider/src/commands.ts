import * as vscode from 'vscode';
import { getApiKey, setApiKey, deleteApiKey } from './secrets';
import { testApiConnection, DeepSeekError } from './deepseekClient';

/**
 * Register all DeepSeek commands on the given extension context.
 *
 * @param context  The extension context (for SecretStorage).
 * @param onKeyChange  Optional callback invoked after the API key is set or cleared,
 *                     so the provider can fire `onDidChangeLanguageModelChatInformation`.
 */
export function registerCommands(
    context: vscode.ExtensionContext,
    onKeyChange?: () => void,
): vscode.Disposable[] {
    const disposables: vscode.Disposable[] = [];

    disposables.push(
        vscode.commands.registerCommand('deepseek.setApiKey', () => setApiKeyCommand(context, onKeyChange)),
    );
    disposables.push(
        vscode.commands.registerCommand('deepseek.clearApiKey', () => clearApiKeyCommand(context, onKeyChange)),
    );
    disposables.push(
        vscode.commands.registerCommand('deepseek.testConnection', () => testConnectionCommand(context)),
    );

    return disposables;
}

async function setApiKeyCommand(
    context: vscode.ExtensionContext,
    onKeyChange?: () => void,
): Promise<void> {
    const existingKey = await getApiKey(context);

    const prompt = existingKey
        ? 'An API key is already set. Enter a new key to replace it (or press Escape to cancel):'
        : 'Enter your DeepSeek API key:';

    const key = await vscode.window.showInputBox({
        prompt,
        password: true,
        placeHolder: 'sk-...',
        ignoreFocusOut: true,
        validateInput: (value) => {
            if (!value.trim()) {
                return 'API key cannot be empty.';
            }
            return undefined;
        },
    });

    if (key === undefined) {
        return; // User cancelled
    }

    await setApiKey(context, key);
    vscode.window.showInformationMessage('DeepSeek API key saved securely.');

    // Notify VS Code that model availability may have changed
    onKeyChange?.();
}

async function clearApiKeyCommand(
    context: vscode.ExtensionContext,
    onKeyChange?: () => void,
): Promise<void> {
    const existingKey = await getApiKey(context);

    if (!existingKey) {
        vscode.window.showInformationMessage('No DeepSeek API key is currently stored.');
        return;
    }

    const confirm = await vscode.window.showWarningMessage(
        'Are you sure you want to remove your DeepSeek API key?',
        { modal: true },
        'Remove Key',
    );

    if (confirm !== 'Remove Key') {
        return;
    }

    await deleteApiKey(context);
    vscode.window.showInformationMessage('DeepSeek API key removed.');

    // Notify VS Code that model availability may have changed
    onKeyChange?.();
}

async function testConnectionCommand(context: vscode.ExtensionContext): Promise<void> {
    const key = await getApiKey(context);

    if (!key) {
        const setNow = await vscode.window.showWarningMessage(
            'No DeepSeek API key configured. Set one now?',
            'Set API Key',
            'Cancel',
        );

        if (setNow === 'Set API Key') {
            await vscode.commands.executeCommand('deepseek.setApiKey');
        }
        return;
    }

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'Testing DeepSeek API connection...',
            cancellable: false,
        },
        async () => {
            try {
                await testApiConnection(key);
                vscode.window.showInformationMessage(
                    '✅ DeepSeek API connection successful. Your API key is valid.',
                );
            } catch (err: unknown) {
                if (err instanceof DeepSeekError) {
                    vscode.window.showErrorMessage(`❌ ${err.message}`);
                } else {
                    vscode.window.showErrorMessage(
                        `❌ Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
                    );
                }
            }
        },
    );
}
