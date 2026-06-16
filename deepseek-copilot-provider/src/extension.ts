import * as vscode from 'vscode';
import { DeepSeekChatProvider } from './deepseekProvider';
import { registerCommands } from './commands';

/**
 * Called when the extension is activated.
 *
 * Registers DeepSeek as a Language Model Chat Provider so its models appear
 * in the Copilot Chat model picker, and registers user-facing commands for
 * API key management.
 */
export function activate(context: vscode.ExtensionContext): void {
    console.log('[DeepSeekCoder] Extension activating...');
    console.log('[DeepSeekCoder] VS Code version:', vscode.version);
    console.log('[DeepSeekCoder] vscode.lm available:', !!vscode.lm);

    // ---- Language Model Chat Provider ----
    try {
        const provider = new DeepSeekChatProvider(context);
        const providerDisposable = vscode.lm.registerLanguageModelChatProvider('DeepSeek', provider);
        context.subscriptions.push(providerDisposable);
        console.log('[DeepSeekCoder] LanguageModelChatProvider registered successfully for vendor "DeepSeek"');
    } catch (err) {
        console.error('[DeepSeekCoder] Failed to register LanguageModelChatProvider:', err);
        vscode.window.showErrorMessage(`DeepSeekCoder: Failed to register provider — ${err instanceof Error ? err.message : String(err)}`);
    }

    // ---- Commands ----
    const commandDisposables = registerCommands(context);
    for (const disposable of commandDisposables) {
        context.subscriptions.push(disposable);
    }
    console.log('[DeepSeekCoder] Commands registered.');

    // ---- Status bar indicator (optional but helpful) ----
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100,
    );
    statusBarItem.text = '$(hubot) DeepSeek';
    statusBarItem.tooltip = 'DeepSeek Provider for Copilot Chat';
    statusBarItem.command = 'deepseek.testConnection';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
    console.log('[DeepSeekCoder] Extension activated successfully.');
}

/**
 * Called when the extension is deactivated.
 */
export function deactivate(): void {
    // Disposables registered via context.subscriptions are cleaned up automatically.
}
