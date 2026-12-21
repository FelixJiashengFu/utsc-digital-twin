# Campus guides · 校园数字人

[Mei · 学生中心](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=mei) ·
[Marcus · 理科楼](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=marcus) ·
[Olivia · 高地溪](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=olivia)

## 中文快速上手

点地图上的头像或「校园数字人」。先试试「去 EV 要多久？」。回复下方的地点可以打开地图路线，点人物名字下面的地点可以去步道上找这位向导。扬声器按钮使用浏览器朗读，声音和语言取决于设备。人物与身份均为虚构，步行时间来自 2026 年 10 月地图，无法确认实时开放情况。

**接入模型**。点「模型设置」，选择连接方式，填完整 API 地址、模型 ID 和服务需要的临时令牌。点「测试连接」会发送一条简短请求，服务商可能计费。点「应用」只修改当前数字人。勾选「应用到全部三位数字人」可共用连接，各自的聊天记录仍然分开。

**公开网站**默认使用校园地图，不预置付费模型。浏览器直连要求服务允许本站跨域访问（CORS）。如果服务不支持浏览器请求、需要长期密钥，或使用本机 Ollama，请运行本地版。切勿把密钥写入网址、源码、截图、分享链接或仓库。

**Windows 本机版**。安装 Node.js 20 或更新版本、Ollama 和至少一个本地对话模型后，解压项目，双击根目录的 `Start-Campus-Guides.cmd`。保留终端窗口，使用结束按 Ctrl+C。该脚本使用已有模型，不下载权重。优先选择已安装的 `qwen3:0.6b`，否则选体积最小的本地模型。若选中的是嵌入模型，请用下方命令指定对话模型。

## English quick start

Open **Meet the guides** or select a portrait on the map. Try “Where’s the library?” or “How far is EV?”. The place button opens the route from your current walking origin. Select the location under a guide’s name to visit their 3D character. Select the speaker to hear replies through your browser. Voices depend on the device.

**Model settings** applies to one guide unless you check **Apply to all three guides**. A connection test sends a short prompt and may incur provider charges. The public site starts with a local map lookup. It contains no shared account or API key. Each guide has a separate chat. Changing the connection clears that guide’s history.

## Protocols · 支持的接口

| Setting | Request and answer |
| --- | --- |
| OpenAI compatible | POST a chat-completions request. Enter a full endpoint or a base ending in `/v1`. Uses Bearer authentication when supplied. Returns `choices[0].message.content`. |
| OpenAI Responses | POST to `/v1/responses` with instructions and input turns. Reads output text parts. |
| Anthropic Messages | POST to `/v1/messages` with system, messages and max_tokens. Uses `x-api-key`. Use the local relay for provider credentials. |
| Gemini generateContent | Use a URL ending in `/models/{model}:generateContent`. Enter the model ID without `models/`. Uses `x-goog-api-key`. |
| Ollama | POST to `http://127.0.0.1:11434/api/chat` on the local machine. Use an installed chat model. |
| Custom JSON | Non-streaming JSON POST with a user-defined request body, token header and response field. |

A model must have a text interface. Streaming-only responses, signed requests, multi-step jobs, proprietary SDKs or unusual authentication need an adapter serving one of the formats above. The browser never executes model output. Map actions are chosen from the local directory.

适合能以文本对话的模型。仅支持流式输出、需要签名、异步轮询或专用 SDK 的服务，需要先用网关转换为上表中的格式。

## Local Ollama · 在本机使用 Ollama

The checked-in site works with Node.js 20+ without installing npm dependencies. The launcher reuses Ollama at `127.0.0.1:11434` or starts a temporary local instance. Run these commands from the repository root. The printed URL opens the Chinese welcome guide. Use **English** inside the dialog to switch languages.

```powershell
ollama list
$env:UTSC_GUIDE_MODEL = 'qwen3:0.6b'
npm run serve:ollama
```

Replace the model name with one listed on your machine. On Windows, double-click `Start-Campus-Guides.cmd` to launch in a browser. If requests fail, check that Ollama is running and that the chosen model supports chat. The local preview avoids granting public websites access to your local model.

## Server-side keys · 服务端密钥

For a fixed upstream, pass the settings to the Node preview process. On Windows PowerShell, the following example reads a key from a masked prompt. Set your model ID and base URL first. Keep the terminal open while using the printed address.

下面的示例在本机启动转发服务。替换模型 ID 和接口地址后，在 PowerShell 中输入密钥。长期密钥保留在本地 Node 进程中，浏览器只能提交对话，不能更改转发目的地。地址仅供本机使用。

```powershell
$env:UTSC_GUIDE_PROVIDER = 'chat'
$env:UTSC_GUIDE_ENDPOINT = 'https://api.openai.com/v1/chat/completions'
$env:UTSC_GUIDE_MODEL = 'your-model-id'
$secret = Read-Host 'API key' -AsSecureString
$env:UTSC_GUIDE_TOKEN = [System.Net.NetworkCredential]::new('', $secret).Password
try { node tools/serve.mjs 8642 } finally {
  Remove-Item Env:UTSC_GUIDE_TOKEN
  $secret.Dispose()
}
```

The relay accepts `chat`, `responses`, `anthropic`, `gemini`, `ollama` or `custom` as `UTSC_GUIDE_PROVIDER`. Omit the endpoint to use the built-in provider URL except for custom JSON. The relay binds to IPv4 loopback, only accepts same-origin JSON messages, and never forwards browser-selected targets or headers. A hosted multi-user deployment needs its own authenticated gateway and rate limits. GitHub Pages only serves the static site.

## Custom JSON · 自定义请求

For a service that accepts a history, use a template like this. The placeholders must be **quoted JSON strings**. The adapter replaces each one after parsing the template, so quotes and newlines in user input remain data.

模板中的变量需要用双引号包住。变量在解析 JSON 后替换，用户输入的换行和引号不会改写请求结构。

```json
{
  "model_id": "{{model}}",
  "instruction": "{{system}}",
  "history": "{{turns}}",
  "stream": false
}
```

- `{{turns}}` is an array of recent user and assistant messages, including the latest question. `{{messages}}` includes the system message first.
- `{{prompt}}` is only the latest question. `{{conversation}}` is the transcript as plain text.
- `{{model}}` and `{{system}}` are the configured model ID and the guide’s instructions with relevant campus facts.
- Use `result[0].text` for a reply shaped like `{"result":[{"text":"Hello!"}]}`. Use `$` for a JSON string. The default token header is `Authorization: Bearer …`. A named header such as `X-API-Key` receives the token directly.

例如，服务返回 `{"result":[{"text":"你好"}]}` 时，把回复字段填成 `result[0].text`。需要原始令牌时，将请求头填成服务要求的名称，例如 `X-API-Key`。本机转发服务支持相同模板，对应环境变量为 `UTSC_GUIDE_BODY`、`UTSC_GUIDE_PATH` 和 `UTSC_GUIDE_HEADER`。

## Privacy · 隐私

The viewer keeps settings and chat in page memory. Reloading clears them. For direct API use, the selected service receives the token, question, up to six preceding successful turns of dialogue, the guide role and relevant public place facts. Device location, manual coordinates, camera and saved places are excluded. Trip estimates from GPS or a manually dropped start pin stay local. A provider may retain the messages you send. Speech synthesis follows your browser or operating system’s voice settings. Use a backend for long-lived keys, as in [OpenAI’s key guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

本页只在内存中保留设置和聊天，刷新后清除。直连时，所选服务会收到令牌、本次问题、最近最多六轮成功对话、角色说明以及相关的公开地点资料。GPS 和手动图钉坐标、由这些位置推算的行程、相机和收藏夹不会自动传给模型。请勿在问题里写入隐私信息。第三方服务可能保留收到的消息。

## References

[Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) ·
[Responses](https://developers.openai.com/api/reference/resources/responses/methods/create) ·
[Claude Messages](https://platform.claude.com/docs/en/api/messages/create) ·
[Gemini](https://ai.google.dev/api/generate-content) ·
[Ollama chat](https://docs.ollama.com/api/chat) ·
[Ollama origins](https://docs.ollama.com/faq)
