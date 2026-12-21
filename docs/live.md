# Live campus · 多人校园

[校园地图说明 · Map guide](../README.md) · [AI 向导 · Campus guides](guides.md) · [人物建模 · Character models](campus-people.md)

## 和朋友一起逛校园

[**进入公共校园**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&join=campus) ·
[**新建小组**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&join=new)

1. 在地图上点「多人校园」，或打开上方链接。从 **11 个可控形象**中选一个，预览衣服颜色和配饰，取一个房间里没人用的昵称（最多 20 个字符）。毕业年份可填四位数字，专业最多 40 个字符，两项都可以留空。
2. 点「进入校园」，你会出现在学生中心附近。公共校园向所有访客开放。想另开房间，先新建小组，进入后点「邀请朋友」复制本组链接发给朋友。朋友如果也点「新建小组」，会进入另一个房间。
3. 点在线人数打开名单。「去找对方」会把你的角色移到对方身边。「一起走」会跟着对方走，自己操作移动即可停止跟随。也可以挥手或打开「房间聊天」发言。
4. 想一起去上课，让领路的人点「去教学楼」，选择楼名再点「出发」。同伴在在线名单里点领路人旁的「一起走」，就会沿室外步道跟到楼外。点剩余距离或自己移动即可停止自动行走。
5. 点「离开」回到原来的地图。短暂断线时页面会尝试重连，成功后回到学生中心附近。

[查看校园活动](campus-days.md)。咖啡师 Lina、主唱 Theo、跑团队长 Kai、志愿者 June 和摄影师 Sam 活跃在学生中心北草坪。点「实时地图」可查找他们，点「校园活动」可预约长椅、免费虚拟饮品、演出、欢乐跑和合影。另有一条四站集章路线。活动进度、配饰和印章对同房访客可见，离开或重新连接后，进度随原会话结束。

### 偶遇向导，跟着散步

进房时，一位向导会用你的昵称打招呼。单人地图里的 Mei、Marcus 和 Olivia 在这里多了三位伙伴，分别是户外社团志愿者 Nora、校园电台主持人 Eli 和艺术专业校友 Iris。你可以选择与向导相同的形象，向导仍会独立活动，头顶的名字带有 **AI** 标记。

- **路上遇见你。** 在离空闲向导约 1 到 4 米的地方稍停，彼此之间没有建筑遮挡时，向导可能转身、挥手，主动和你打招呼。正在带队、和另一位向导交谈或刚问候过访客时，他们会暂缓招呼。点「提问」可以在房间里公开回应。
- **向导彼此交谈。** Nora 和 Eli 会在学生中心附近碰头。走不同路线的向导在附近相遇时，如果两人都有空，也会停下聊几句。走近时可以看见对话气泡。出现双人对话卡片时，点「去看看」可移到正在说话的人身边。
- **会合与随行。** 打开「AI 向导」选头像，或点场景中向导的名字。面板显示动态和实时直线距离。「会合」把你移到向导当前所在处。「随行散步」会沿路跟着未带队的向导走。点「停止跟随」或自己走动即可结束随行。想跟上正在带队的向导，请选「加入这支队伍」。
- **想安静逛校园。** 在「AI 向导」里取消勾选默认开启的「附近交谈」。这个开关（`#liveSocial`）只影响你的界面，关闭后不会主动触发路遇问候，也会收起附近向导之间的闲聊。其他人仍可看到他们交谈，房间里的公开消息和导览仍可用。

### 问向导，和朋友组团

1. **问路。** 在「房间聊天」的「发送给」里选向导，或直接输入 `@Mei 图书馆在哪儿？`、`@Marcus EV 是哪栋楼？`、`@Olivia 带大家去河谷`。也可在向导面板点「公开提问」。提到图书馆时，Mei 会推荐学术资源中心（AC）。点回复下方的「带大家去 AC」打开路线选择。
2. **发团。** 6 位向导各有一条主题路线，详见下方路线表。在「AI 向导」中选人物，从「向导带队」选择主题路线，或指定 45 栋建筑中的任意一栋。点「发起组团游览」，队伍在学生中心附近集合。倒计时 6 秒后出发，每站停留 12 秒，向导转身介绍地标。顶部提示显示下一站和沿路剩余距离。走完后队伍返回学生中心。楼外停靠点依据地图步道和建筑轮廓推算，入口与实际开放情况请现场确认。
3. **中途加入。** 点顶部队伍提示，再点「加入这支队伍」。你会跟上当前进度。每位向导同一时间只带一支队伍，想另选路线可以找空闲的向导。
4. **离队。** 点「正在跟随」旁的 ×、在向导面板点「退出队伍」，或直接用 WASD、方向键或摇杆走动。其他人可以继续。最后一人离队后，这次导览结束。

### 哪些对话会发给别人

- **路遇对话免费。** 房间同步人物的位置和相遇时机，浏览器根据当前语言显示[内置双语台词](../src/campus-chat.js)。向导彼此的闲聊不写入房间聊天记录。路遇问候可能被附近访客看到。
- **公开问答免费。** 即使只 @ 一位向导，问题和回答仍会发给房间内的所有人。房间服务用[内置规则和校园资料](../src/live-dialogue.js)回答，不调用模型或你的 API 密钥。可以试试 `@Nora 有什么步道？`、`@Eli 你想录哪些声音？`、`@Iris 去哪里画速写？`。两分钟内向同一位向导追问，可沿用上次提到的地点。切回「所有人」继续和同伴聊天。
- **「私聊 · API」仅供自己使用。** 六位向导和五位活动伙伴各有独立的私聊记录。房间服务和其他访客不会收到私聊消息或模型密钥。默认地图问答在浏览器内完成。若在「模型设置」接入自己的模型，所选服务会收到问题、近期私聊和相关校园资料，服务商可能收费或保留请求。点「返回房间」继续同行。私聊保留在本页内存中，刷新页面即可清除。详见[模型接入与隐私](guides.md)。

**每个房间最多 20 人。拿到邀请链接的任何人都能加入。** 房间内的访客能看到昵称、选填资料、虚拟形象、地图上的虚拟位置和发言。身份与学籍未经核验，建议使用昵称，避免透露姓名、学号或联系方式。每条消息最多 240 个字符。「静音」只在你的设备上隐藏对方的消息和挥手，对方仍能看到你发到房间的内容。

进入房间需要联网，无需开启 GPS、填写 API 密钥或调用 AI 模型。服务只在连接期间保留会话状态，不建立长期个人档案，也不保存聊天历史。新加入的人看不到之前的消息，已收到消息的人可能自行保留副本。

## Meet friends on campus

[**Public campus**](https://felixjiashengfu.github.io/utsc-digital-twin/?join=campus) ·
[**New group link**](https://felixjiashengfu.github.io/utsc-digital-twin/?join=new)

1. Select **Join live campus** on the map or open a link above. Choose one of **11 playable avatars**, preview an outfit colour and accessory and enter a nickname unique to the room (up to 20 characters). Class year (four digits) and major (up to 40 characters) are optional.
2. Choose **Enter campus** to appear near the Student Centre. The public campus is open to everyone. For a separate group, create a new room, then use **Invite** inside it. Send friends the copied link. Opening **New group link** again creates a different room.
3. Open the visitor count to see **Here now**. **Go to them** moves your avatar beside another visitor. **Walk together** follows them until you stop following or take over movement. Wave or send a message to everyone in **Room chat**.
4. To head to class together, have one person choose **Walk to a building**, select a destination and press **Walk**. Others can choose **Walk together** next to the leader’s name to follow them along outdoor paths. Click the remaining distance or take over movement to cancel a route.
5. Choose **Leave** to return to the map. After a brief network loss the viewer attempts to reconnect. Rejoining places you near the Student Centre again.

[Explore Campus Days](campus-days.md). Find Lina, Theo, Kai, June and Sam on the Student Centre lawn with **Live map**. Use **Campus events** for bench chats, virtual drinks, the concert, a fun run and group photos. Use **Stamps** for a four-stop guided walk. Other visitors see your activities, accessories and stamps. Leaving or reconnecting ends the original session and its progress.

### Meet a guide on the path

A guide greets you by nickname when you enter. Outdoors volunteer Nora, campus radio host Eli and arts alumna Iris join the three map guides, Mei, Marcus and Olivia. You can choose the same look as a guide. The guides move independently and have **AI** beside their names.

- **Passing greetings.** Pause about 1–4 metres from an available guide with no building between you. They may turn, wave and greet you by name. Guides give priority to tours and conversations and leave time between greetings. Select **Ask** to respond in the room.
- **Conversations.** Look for Nora and Eli near the Student Centre. Guides on different walks can also stop for a chat when they cross paths near you. As you approach, you can read their speech bubbles. When a card with two portraits appears, select **Join them** to move beside the current speaker.
- **Meet or follow.** Choose a portrait in **AI guides** or tap a guide’s name in the scene. The panel shows their activity and updates the straight-line distance from you. **Meet** moves you beside the guide. **Walk along** follows a guide who is free to explore. Select **Stop following** or move manually to end the stroll. If the guide is leading a tour, select **Join this walk** instead.
- **Quiet walks.** In **AI guides**, clear **Nearby chat** (`#liveSocial`, on by default) to stop triggering passing greetings and hide nearby dialogue on your device. Other visitors can still see the conversations. Room messages and tours stay available.

### Ask a guide and start a group walk

1. **Ask in the room.** Pick a recipient in **Room chat**, choose **Ask in chat** in the guide panel, or type `@Mei Where’s the library?`, `@Marcus What is EV?` or `@Olivia Take us to the valley`. Mei will suggest the Academic Resource Centre (AC) for the library. Select **Lead us to AC** below the answer to open the route picker.
2. **Start a walk.** Each of the six guides has a themed tour listed below. Open **AI guides**, choose a guide and use **Guided walk** to pick their route or a round trip to any of the 45 mapped buildings. Select **Lead a group** to gather at the Student Centre. The group leaves after six seconds. The banner shows the next stop and remaining path distance. At each stop the guide turns to face the group for a 12-second introduction. The walk returns to the Student Centre. The outdoor stopping points are based on mapped paths and building footprints. Check entrances and access locally.
3. **Join on the way.** Select the active tour banner and **Join this walk** to catch up with the group. Each guide leads one walk at a time. Choose another available guide for a different route.
4. **Step out.** Click the × on **Following**, choose **Leave this walk** in the guide panel, or move with WASD, the arrow keys or the joystick. Others can carry on. The walk ends when the last visitor steps out.

### Who can see a conversation?

- **Passing conversations are free.** The room synchronizes movement and timing. Your browser displays [built-in dialogue](../src/campus-chat.js) in English or Chinese. Conversations between guides stay out of the room chat log. Visitors nearby may see a greeting.
- **Public questions are free.** Everyone in the room receives the question and answer, even if you mention just one guide. The room service uses [built-in rules and campus facts](../src/live-dialogue.js) without calling a model or using your API key. Try `@Nora Any hiking trails?`, `@Eli What sound would you record?` or `@Iris Where should I sketch?`. Ask the same guide a follow-up within two minutes to refer to the previous place. Select **Everyone** to resume chatting with friends.
- **Private · API** opens a separate conversation with each of the six guides and five event hosts. Private messages and model keys stay out of the room service and other visitors’ chats. The default map answers run in your browser. If you connect a model in **Model settings**, your chosen service receives the question, recent private messages and relevant campus context. It may charge for requests or retain them. Select **Back to room** to return. Private conversations stay in page memory until cleared or the page reloads. See [model setup and privacy](guides.md).

**Each room holds up to 20 visitors. Anyone with the invitation link can join.** Visitors see your nickname, optional details, avatar, virtual position and room messages. Profiles and student status are unverified. Avoid sharing personal contact details or student numbers. Messages have a 240-character limit. **Mute** hides someone’s messages and waves on your device. They can still see what you post.

Joining requires a network connection and uses no GPS, model key or AI request. The service keeps session state for active sockets, with no persistent profile or chat archive. New arrivals see no previous messages. People who received a message may keep their own copy.

## Group routes · 组团路线

| Guide · 向导 | Tour · 主题 | Stops · 途中停靠点 |
| --- | --- | --- |
| Mei | Student life · 校园生活 | SL Student Centre 学生中心 → HL Highland Hall 高地楼 → AC Academic Resource Centre 学术资源中心 |
| Marcus | North campus science · 北校区理科楼 | IC Instructional Centre 教学中心 → EV Environmental Science & Chemistry Building 环境科学与化学楼 → IA Sam Ibrahim Building 萨姆·易卜拉欣楼 |
| Olivia | Campus history · 校园建筑往事 | BV Bladen Wing 布莱登翼楼 → SW Science Wing 科学翼楼 → HW Humanities Wing 人文翼楼 |
| Nora | Valley walk · 河谷漫步 | SW Science Wing 科学翼楼 → ML Miller Lash House 米勒·拉什宅邸 |
| Eli | Student hangouts · 校园聚会地 | SL Student Centre 学生中心 → BV Bladen Wing 布莱登翼楼 → HL Highland Hall 高地楼 |
| Iris | Architecture sketch walk · 建筑速写 | AC Academic Resource Centre 学术资源中心 → HW Humanities Wing 人文翼楼 → BV Bladen Wing 布莱登翼楼 |

## Along the paths · 步道沿线

Find the [five new Blender models](../tools/blender-commons.py) around campus. The [placement list](../src/commons.js) uses the same building codes as the walks. 下面五类场景由 Blender 建模，表中列出邻近建筑的代码，方便沿途寻找。

| Scene · 场景 | Nearby buildings · 邻近建筑 |
| --- | --- |
| Ravine Coffee cart · 咖啡车 | SL, IC |
| UTSC book swap · 换书摊 | SL, AC |
| Tables under parasols · 遮阳伞桌椅 | SL, AC, EV, IC |
| Club notice boards · 社团公告栏 | SL, AC, EV, IC, SW |
| Carbon sculptures · 碳原子雕塑 | EV, SW |

Look for the welcome sign, flower planters, benches, bicycles and lamps around the Student Centre. The façade panels and murals near SL, BV and HL are also part of the [Blender scene](../tools/blender-campus.py). [Furnishing locations](../src/furniture.js) are illustrative and do not establish the position of real fixtures.

学生中心附近有迎宾牌、花箱、长椅、自行车和路灯。SL、BV 和 HL 附近的外墙装饰和壁画也由 Blender 建模。设施位置为数字校园的场景设计，未经实地测绘。

## Controls · 操作

| Action · 操作 | Desktop · 电脑 | Phone · 手机 |
| --- | --- | --- |
| Walk · 行走 | WASD or arrow keys · 方向键 | Drag the stick · 拖动摇杆 |
| Jog · 慢跑 | Hold Shift while walking · 行走时按住 Shift | — |
| Look around · 转向 | Drag or use Q/E · 拖动或按 Q/E | Drag the scene · 拖动画面 |
| Zoom · 缩放 | Mouse wheel · 鼠标滚轮 | — |
| Walk to a point · 走到指定地点 | Click open ground · 点击空地 | Tap open ground · 轻点空地 |
| Change camera · 切换视角 | Follow cam, Front, Overhead · 跟随、正面、俯瞰 | Camera button · 相机按钮 |
| Open chat · 打开聊天 | Enter with the scene focused · 场景中按回车 | Room chat · 房间聊天 |
| Leave · 离开 | Esc closes open panels first · Esc 先收起面板 | Leave · 离开按钮 |

If a path is blocked, pick another point or use **Go to them**. If a room is full, create a new group and invite your friends. 如果路线不通，可另选空地或点「去找对方」。房间满员时可新建小组，再邀请朋友加入。

## Check multiplayer · 测试多人功能

### Offline checks · 离线测试

From the repository root, use Node.js 20+ to check the room protocol, bilingual answers, trips and group timing. These checks use the bundled map and in-memory test clients. No browser, network or API key is needed.

在仓库根目录用 Node.js 20 或更新版本运行以下命令，依次检查房间协议、双语问答、路径和组团时序。测试使用自带地图和内存中的模拟访客，无需浏览器、联网或 API 密钥。

```sh
node tools/check-live-protocol.mjs
node tools/check-live-dialogue.mjs
node tools/check-live-paths.mjs
node tools/check-live-expeditions.mjs
node tools/check-campus-stroll.mjs
node tools/check-street-life.mjs
node tools/make-live-trails.mjs --check
```

The last command verifies that [the shared routes](../src/live-trails.js) match the source data. After changing the map, run `node tools/make-live-trails.mjs` to regenerate them before rebuilding the viewer and the room service.

最后一条命令只核对共享路径是否与源数据一致。更新地图后，先运行 `node tools/make-live-trails.mjs` 重新生成路径，再构建网页和房间服务。

For the Blender models, `npm run test:commons` checks all 17 new placements, collision zones and camera cutaways with Node.js 22.15+.
另用 Node.js 22.15 或更新版本执行 `npm run test:commons`，可以检查新加入的 17 处设施、碰撞范围和镜头遮挡。

### Live checks · 在线测试

From the repository root, follow the [build steps](../README.md#rebuild) and keep `npm run serve` running. In a second terminal, choose the check you need.

在仓库根目录按[构建说明](../README.md#rebuild)启动 `npm run serve`，另开终端按需运行以下命令。

```sh
npm run qa:live
npm run qa:live -- https://felixjiashengfu.github.io/utsc-digital-twin/
node tools/qa-live-private.mjs http://localhost:8642/
node tools/qa-live-guides.mjs http://localhost:8642/
node tools/qa-live-guides.mjs https://felixjiashengfu.github.io/utsc-digital-twin/
```

The first two commands test desktop and phone sessions, movement, chat, invites and departure. The private chat check uses a simulated model response and inspects the data sent to the room and model. The last two run the same guided-walk test against the local preview or the published site. Two visitors ask about the library, travel with Mei, stop at SL and leave the group. A visitor then catches up mid-tour on a round trip to SL. Each run uses a fresh room, connects to the configured live WebSocket server and writes screenshots to `qa/`.

前两条命令测试桌面和手机会话的移动、聊天、邀请和离开。第三条命令使用模拟模型响应，分别检查私聊和房间收到的数据。后两条分别在本地预览和已发布站点验证双人问答、跟随 Mei、在 SL 停靠、离队和中途加入。每次测试都使用新房间，截图写入 `qa/`。本地预览也会连接已配置的实时服务器。

`npm run qa:live-walk` checks a group invitation, nickname conflicts and two visitors walking towards IC together. 运行 `npm run qa:live-walk` 可验证邀请链接、重名提示和双人结伴前往 IC。

Run `node tools/qa-encounters.mjs http://localhost:8642/` or replace the URL with the published site root. Two visitors check passing greetings, a shared conversation, the nearby chat switch, following a guide and starting Eli’s walk.

运行 `node tools/qa-encounters.mjs http://localhost:8642/`，或把本地地址换成已发布站点的根地址。脚本用两名访客验证主动问候、双端同步的对话、附近交谈开关、随行散步和 Eli 带队出发。

`npm run qa:network` checks the deployed service directly in two fresh rooms. This optional check uses live sockets without a browser. 如需单独检查线上服务，可运行 `npm run qa:network`。它直接建立真实连接，使用两个新房间，无需浏览器。

## Host a fork · 部署自己的版本

The map is a static site. The [connection module](../src/live-connection.js) opens a WebSocket after the visitor confirms entry. The published service uses `wss://utsc-campus-live.molastria.workers.dev/v1/rooms/<room>`. A [Cloudflare Worker](../live/src/index.ts) limits connection attempts by IP address and routes each room to its own Durable Object. Room names are `campus` or 12 lowercase hexadecimal characters. The room link carries no profile fields.

地图是静态网站。访客确认进入后，[客户端](../src/live-connection.js)才会建立 WebSocket 连接。[Cloudflare Worker](../live/src/index.ts) 按 IP 地址限制连接频率，将每个房间分给独立的 Durable Object。公共房间名为 `campus`，小组名是 12 位小写十六进制字符。邀请链接不含个人资料。

1. Choose your own Worker name in [cloudflare.config.ts](../live/cloudflare.config.ts). In [the Worker](../live/src/index.ts) set `site` to your exact Pages origin, for example `https://yourname.github.io`, without a path or trailing slash. Update the origin in [the Worker tests](../live/test/index.test.ts) too.
2. In `live/`, use Node.js 22.19+ on the 22.x line, 24.11+ on the 24.x line, or 26+. Install and check the [Worker package](../live/package.json). Its scripts use the project-local `cf` CLI. After authenticating to your Cloudflare account, deploy when ready.
3. In [live-connection.js](../src/live-connection.js) set `service` to your Worker’s own `wss://` hostname with the `/v1/rooms/` suffix. Rebuild the map from the repository root with `npm run build` and publish the updated `dist/`. Update the host and origin in [the optional network check](../tools/check-live-network.mjs) if you run it.

部署分支时，请自行命名 Worker，把服务端的 `site` 和测试中的来源改成你的 Pages 源地址（仅协议与域名）。在 `live/` 目录安装依赖并检查，用项目内的 `cf` 工具部署到自己的 Cloudflare 账户。随后把客户端 `service` 改成自己的 Worker 地址，保留 `/v1/rooms/` 路径。回到仓库根目录执行 `npm run build`，再发布 `dist/`。如需运行独立网络测试，也要更新测试里的域名和来源。

```sh
cd live
npm ci
npm run check
npm test
npm run deploy
```

The final command publishes the Worker. Run only the first four lines for local checks. 仅做本地检查时，运行前四行即可，最后一行会发布 Worker。
