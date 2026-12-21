# Campus guides · 校园数字人

[返回地图说明 · Map guide](../README.md) ·
[Mei · 校园生活](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=mei) ·
[Marcus · 理科楼](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=marcus) ·
[Olivia · 高地溪](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=olivia)

## 中文快速上手

[跟小梅自由漫步](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=mei&scene=roam) ·
[三人碰面](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&scene=meet) ·
[跟 Marcus 去 EV](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=marcus&walk=EV)

**去教学楼**。点地图头像或「校园数字人」，输入「带我去 EV」，也可以点「带我去」→「选择教学楼」→「开始带路」。地图上的教学楼卡片也能直接选向导出发。指令在本机解析，无需模型。想先查时间，可以问「去 EV 要多久？」。点回复里的楼名看普通路线，点旁边的「带我去」开始室外带路。

**选起点**。默认从公交总站出发，可在地图上点「设起点」更改。若在「自由漫步」中点「带我去」，会从向导脚下的步道出发。带路时其他两位向导继续走动。结束或中途退出后，带路的向导从停下的位置继续漫步。

**跟着走**。沿青色路线看转弯提示和剩余距离。可暂停、拖动进度条、切换跟随、正面或俯瞰视角，或点「跳到终点」→「查看教学楼」。播放速度可选 1× 到 32×，从 8× 起会自动切到俯瞰。「步行选项」里的步速会改变预计用时，播放倍速只改变演示速度。焦点在场景上时，空格键可暂停或继续，Esc 返回地图。

**室外路线**。普通地图路线可能穿过楼内，也可能包含直线连接段。向导会走可连通的室外路网，避开建筑、室内通道和隧道，起点和终点都可能有偏移。到达时会显示距楼体的大约距离。「避开楼梯」只排除已标注的台阶。如果没有连通路线，请检查该选项或更换起点。地图依据 2026 年 10 月数据制作，入口、开放情况和无障碍通行条件需现场确认。

**自由漫步与碰面**。向导各自选路，偶遇时会停下交谈。在「自由漫步」中点头像可换人跟随。「碰面聊天」会直接把三位虚构向导安排到学生中心附近，再让他们沿不同步道走到一起。默认台词在本地轮流播放，不调用模型。点扬声器可开启互聊朗读，只使用浏览器识别为本机的对应语言语音。设备没有合适语音时，仍可阅读字幕。

**AI 互聊**。先在「模型设置」中为至少两位向导配置连接。三人集合后点「AI 互聊」，确认参与者名单，输入话题并点「发送话题」。例如「新生只有一小时，应该先去哪儿？」。参与者按各自角色依次提议、回应，有第三位时再总结下一步。每位参与者最多请求一次，可能计费。各自的模型服务会收到话题和本轮此前的发言，不会收到私聊记录。点「结束互聊」或按 Esc 可停止该轮，已发出的请求仍可能计费。

**接入模型**。点「模型设置」，选择连接方式，填完整 API 地址、模型 ID 和服务需要的临时令牌。点「测试连接」会发送一条简短请求，服务商可能计费。点「应用」只修改当前数字人。勾选「应用到全部三位数字人」可共用连接，各自的聊天记录仍然分开。

**公开网站**默认使用校园地图，不预置付费模型。浏览器直连要求服务允许本站跨域访问（CORS）。如果服务不支持浏览器请求、需要长期密钥，或使用本机 Ollama，请运行本地版。切勿把密钥写入网址、源码、截图、分享链接或仓库。

**Windows 本机版**。安装 Node.js 20 或更新版本、Ollama 和至少一个本地对话模型后，解压项目，双击根目录的 `Start-Campus-Guides.cmd`。保留终端窗口，使用结束按 Ctrl+C。该脚本使用已有模型，不下载权重。优先选择已安装的 `qwen3:0.6b`，否则选体积最小的本地模型。若选中的是嵌入模型，请用下方命令指定对话模型。

## English quick start

[Walk along with Olivia](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=olivia&scene=roam) ·
[Meet all three](https://felixjiashengfu.github.io/utsc-digital-twin/?scene=meet) ·
[Walk to IC with Mei](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=mei&walk=IC)

**Go to a building.** Select a portrait or **Meet the guides** and type “Take me to EV”. You can also choose **Guide me** → **Choose a building** → **Start walk**, or pick a guide on a building card. Navigation commands run locally. Ask “How far is EV?” to see the regular route estimate. The building name opens the map route. The adjacent **Guide me** button starts an outdoor walk.

**Choose a start.** The map defaults to the UTSC bus loop. Use **Set start** to change it. Selecting **Guide me** during **Walk along** starts from the guide’s current position. Other guides keep moving during the escort. Your guide resumes roaming wherever the walk ends, even if you exit early.

**Follow the route.** The turquoise path shows the way. Watch for turns and the remaining distance. Pause, drag the progress bar or cycle through **Follow**, **Front** and **Overhead** views. **Skip to end** takes you to the destination, where **View building** opens its card. Playback ranges from 1× to 32× and switches to overhead at 8× or faster. **Pace** in **Walking options** adjusts the walking estimate. Playback speed controls how quickly you see the trip. With the scene focused, press Space to pause or resume and Esc to return to the map.

**Outdoor routing.** A regular map route can use indoor shortcuts and estimated straight connectors. The guide follows connected outdoor paths around buildings, excluding indoor segments and tunnels. The nearest suitable path may be offset from your origin or destination. On arrival, check the displayed distance to the building. If no path connects, check **Avoid stairs** or change the start. The filter only excludes mapped stairs. Verify entrances, access and closures on site. The map reflects October 2026.

**Walk along or meet up.** Each fictional guide chooses paths independently. When two cross paths, they may stop to talk. In **Walk along**, switch portraits to follow another guide. **Meet up** stages a gathering near the Student Centre, with three short approaches. The built-in lines run locally without model calls. The meeting speaker button uses only matching voices the browser identifies as on-device. Captions remain available if no voice matches.

**AI chat.** Connect at least two guides in **Model settings**. Once everyone has gathered, select **AI chat**, check the names, enter a topic and choose **Send topic**. Try “A new student has an hour to explore. Where should we go?” The first guide proposes a stop, the next responds and a third, if connected, suggests a next step. Each participant uses their own role and makes at most one request. Their services receive the topic and earlier replies in this round. One-to-one chat history stays separate. **End AI chat** or Esc cancels the round. Providers may charge for requests already sent.

**Model settings** applies to one guide unless you check **Apply to all three guides**. A connection test sends a short prompt and may incur provider charges. The public site starts with a local map lookup. It contains no shared account or API key. Each guide has a separate chat. Changing the connection clears that guide’s history.

## Direct links · 直达链接

Append one of these queries to the [campus URL](https://felixjiashengfu.github.io/utsc-digital-twin/). Add `&lang=zh` for Chinese. The viewer removes scene parameters after opening the view. Copy the example link to share it.

在校园网址后加上下列参数。中文界面再加 `&lang=zh`。打开场景后，页面会自动移除相应参数，分享时请复制示例链接。

| Action · 操作 | Example · 示例 |
| --- | --- |
| Chat · 一对一对话 | [`?guide=mei`](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=mei) |
| Walk along · 自由漫步 | [`?guide=olivia&scene=roam`](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=olivia&scene=roam) |
| Meet up · 三人碰面 | [`?scene=meet`](https://felixjiashengfu.github.io/utsc-digital-twin/?scene=meet) |
| Outdoor escort · 指定教学楼 | [`?guide=marcus&walk=EV`](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=marcus&walk=EV) |

With the [local preview](../README.md#rebuild) running, use `npm run qa:walks` in a second terminal to test the animations, meet-up, escort controls and mobile layouts. The browser tests use simulated model replies.

按[构建说明](../README.md#rebuild)启动本地预览后，另开终端运行 `npm run qa:walks` 检查漫步、互聊、带路和手机布局。测试使用模拟模型回复，无需密钥。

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

The viewer keeps settings and chat in page memory. Reloading clears them. For one-to-one direct API use, the selected service receives the token, question, up to six preceding successful turns of dialogue, the guide role and relevant public place facts. Device location, manual coordinates, camera and saved places are excluded. Trip estimates from GPS or a manually dropped start pin stay local. A provider may retain the messages you send. One-to-one read-aloud follows your browser’s voice settings. Group read-aloud only uses on-device voices. Use a backend for long-lived keys, as in [OpenAI’s key guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

本页只在内存中保留设置和聊天，刷新后清除。一对一对话直连时，所选服务会收到令牌、本次问题、最近最多六轮成功对话、角色说明以及相关的公开地点资料。GPS 和手动图钉坐标、由这些位置推算的行程、相机和收藏夹不会自动传给模型。请勿在问题里写入隐私信息。第三方服务可能保留收到的消息。私聊朗读遵循浏览器的语音设置，互聊朗读只使用本机语音。

## References

[Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) ·
[Responses](https://developers.openai.com/api/reference/resources/responses/methods/create) ·
[Claude Messages](https://platform.claude.com/docs/en/api/messages/create) ·
[Gemini](https://ai.google.dev/api/generate-content) ·
[Ollama chat](https://docs.ollama.com/api/chat) ·
[Ollama origins](https://docs.ollama.com/faq)
