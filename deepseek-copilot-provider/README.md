# DeepSeekCoder — DeepSeek Provider for Copilot Chat

Use **DeepSeek Chat** and **DeepSeek Reasoner** models directly inside the
**GitHub Copilot Chat** panel in VS Code. This extension registers DeepSeek as
a custom [Language Model Chat Provider][lm-api] so the models appear in the
Copilot Chat model picker — no hacks, just the official extension API.

---

## Prerequisites

| Requirement                 | Minimum Version |
|-----------------------------|-----------------|
| **VS Code**                 | 1.116.0+        |
| **GitHub Copilot**          | Active subscription |
| **DeepSeek API key**        | [Get one here][deepseek-platform] |

> **Note:** VS Code 1.116+ is required because the `vscode.lm` Language Model
> Chat Provider API was stabilised in that release.

---

## Installation

### From source (recommended)

```bash
# 1. Clone the repository
git clone https://github.com/deepseekcoder/deepseek-copilot-provider.git
cd deepseek-copilot-provider

# 2. Install dependencies
npm install

# 3. Compile TypeScript
npm run compile

# 4. Package into a .vsix file
npx vsce package

# 5. Install the extension in VS Code
code --install-extension deepseek-copilot-provider-0.1.0.vsix
```

Alternatively, open the project folder in VS Code, press **F5** to launch an
Extension Development Host, and test immediately.

---

## Usage

### 1. Set your API key

Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) and run:

```
DeepSeek: Set API Key
```

Paste your DeepSeek API key (starts with `sk-`). The key is stored securely
using VS Code's built-in **SecretStorage**.

### 2. Test the connection (optional)

```
DeepSeek: Test Connection
```

Verifies your API key is valid and the DeepSeek API is reachable.

### 3. Select DeepSeek in Copilot Chat

Open the **Copilot Chat** panel (`Cmd+Shift+I` / `Ctrl+Shift+I`), click the
**model picker** dropdown at the top, and select either:

| Model                   | Description                                |
|-------------------------|--------------------------------------------|
| **DeepSeek Chat**       | General-purpose chat model (deepseek-chat) |
| **DeepSeek Reasoner**   | Advanced reasoning model (deepseek-reasoner) |

Start chatting — responses stream in real time.

### 4. Manage the API key

| Command                   | Action                          |
|---------------------------|---------------------------------|
| **DeepSeek: Set API Key** | Set or update your API key      |
| **DeepSeek: Clear API Key** | Remove the stored API key     |
| **DeepSeek: Test Connection** | Verify connectivity          |

---

## How It Works

```mermaid
flowchart LR
    subgraph "VS Code"
        CPC[Copilot Chat]
        MP[Model Picker]
    end
    subgraph "Extension"
        DP[DeepSeekChatProvider]
        DC[DeepSeek HTTP Client]
    end
    subgraph "Cloud"
        DSA[DeepSeek API\napi.deepseek.com]
    end

    MP -->|"User selects\nDeepSeek Chat"| CPC
    CPC -->|"vscode.lm\nprovider API"| DP
    DP -->|"Bearer token\nstream=true"| DC
    DC -->|"POST /chat/completions\nSSE streaming"| DSA
    DSA -->|"data: {...}"| DC
    DC -->|"ChatResponseStream"| CPC
```

1. The extension implements the [`LanguageModelChatProvider`][lm-api] interface.
2. On activation it calls `vscode.lm.registerLanguageModelChatProvider('deepseek', provider)`.
3. VS Code shows DeepSeek models in the Copilot Chat model picker.
4. When a user sends a message, the provider forwards it to
   `https://api.deepseek.com/chat/completions` using the OpenAI-compatible format.
5. Responses are streamed token-by-token via Server-Sent Events (SSE).

---

## Error Handling

| Scenario            | Behaviour                                |
|---------------------|------------------------------------------|
| Missing API key     | Prompts user to set one on first use     |
| Invalid API key     | Shows error; user can re-enter via command |
| Rate limit (429)    | Shows "wait and retry" message           |
| Network failure     | Shows connection error                   |
| API server error    | Shows status code and message            |

---

## Security

- The API key is stored in VS Code's **SecretStorage** (system keychain on
  macOS, Credential Manager on Windows, `libsecret` on Linux).
- The key is never hardcoded, logged, or sent anywhere except directly to
  `api.deepseek.com` over HTTPS.

---

## Development

```bash
# Install dependencies
npm install

# Compile (watch mode)
npm run watch

# Run in Extension Development Host
# Press F5 in VS Code, or run:
code --extensionDevelopmentPath=.

# Lint (if configured)
npm run lint
```

---

## License

MIT

[lm-api]: https://code.visualstudio.com/api/extension-guides/ai/language-model-chat-provider
[deepseek-platform]: https://platform.deepseek.com/api_keys
