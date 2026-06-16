import * as vscode from 'vscode';
import { getApiKey, setApiKey, deleteApiKey } from './secrets';
import { testApiConnection, DeepSeekError } from './deepseekClient';

/**
 * Register all DeepSeek commands on the given extension context.
 */
export function registerCommands(context: vscode.ExtensionContext): vscode.Disposable[] {
    const disposables: vscode.Disposable[] = [];

    disposables.push(
        vscode.commands.registerCommand('deepseek.setApiKey', () => setApiKeyCommand(context)),
    );
    disposables.push(
        vscode.commands.registerCommand('deepseek.clearApiKey', () => clearApiKeyCommand(context)),
    );
    disposables.push(
        vscode.commands.registerCommand('deepseek.testConnection', () => testConnectionCommand(context)),
    );

    return disposables;
}

async function setApiKeyCommand(context: vscode.ExtensionContext): Promise<void> {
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
}

async function clearApiKeyCommand(context: vscode.ExtensionContext): Promise<void> {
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
