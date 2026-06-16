import * as vscode from 'vscode';

const SECRET_KEY = 'deepseek.apiKey';

/**
 * Retrieve the DeepSeek API key from VS Code SecretStorage.
 */
export async function getApiKey(context: vscode.ExtensionContext): Promise<string | undefined> {
    return context.secrets.get(SECRET_KEY);
}

/**
 * Store the DeepSeek API key in VS Code SecretStorage.
 */
export async function setApiKey(context: vscode.ExtensionContext, key: string): Promise<void> {
    await context.secrets.store(SECRET_KEY, key.trim());
}

/**
 * Remove the DeepSeek API key from VS Code SecretStorage.
 */
export async function deleteApiKey(context: vscode.ExtensionContext): Promise<void> {
    await context.secrets.delete(SECRET_KEY);
}
