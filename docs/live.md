# Live campus · 多人校园

[校园地图说明 · Map guide](../README.md) · [AI 向导 · Campus guides](guides.md)

## 和朋友一起逛校园

[**进入公共校园**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&join=campus) ·
[**新建小组**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&join=new)

1. 在地图上点「多人校园」，或打开上方链接。选人物和衣服颜色，取一个房间里没人用的昵称（最多 20 个字符）。毕业年份可填四位数字，专业最多 40 个字符，两项都可以留空。
2. 点「进入校园」，你会出现在学生中心附近。公共校园向所有访客开放。想另开房间，先新建小组，进入后点「邀请朋友」复制本组链接发给朋友。朋友如果也点「新建小组」，会进入另一个房间。
3. 点在线人数打开名单。「去找对方」会把你的角色移到对方身边。「一起走」会跟着对方走，自己操作移动即可停止跟随。也可以挥手或打开「房间聊天」发言。
4. 想一起去上课，让领路的人点「去教学楼」，选择楼名再点「出发」。同伴在在线名单里点领路人旁的「一起走」，就会沿室外步道跟到楼外。点剩余距离或自己移动即可停止自动行走。
5. 点「离开」回到原来的地图。短暂断线时页面会尝试重连，成功后回到学生中心附近。

**每个房间最多 20 人。拿到邀请链接的任何人都能加入。** 房间内的访客能看到昵称、选填资料、虚拟形象、地图上的虚拟位置和发言。身份与学籍未经核验，建议使用昵称，避免透露姓名、学号或联系方式。每条消息最多 240 个字符。「静音」只在你的设备上隐藏对方的消息和挥手，对方仍能看到你发到房间的内容。

进入房间需要联网，无需开启 GPS、填写 API 密钥或调用 AI 模型。服务只在连接期间保留会话状态，不建立长期个人档案，也不保存聊天历史。新加入的人看不到之前的消息，已收到消息的人可能自行保留副本。

## Meet friends on campus

[**Public campus**](https://felixjiashengfu.github.io/utsc-digital-twin/?join=campus) ·
[**New group link**](https://felixjiashengfu.github.io/utsc-digital-twin/?join=new)

1. Select **Join live campus** on the map or open a link above. Choose a character, an outfit colour and a nickname unique to the room (up to 20 characters). Class year (four digits) and major (up to 40 characters) are optional.
2. Choose **Enter campus** to appear near the Student Centre. The public campus is open to everyone. For a separate group, create a new room, then use **Invite** inside it. Send friends the copied link. Opening **New group link** again creates a different room.
3. Open the visitor count to see **Here now**. **Go to them** moves your avatar beside another visitor. **Walk together** follows them until you stop following or take over movement. Wave or send a message to everyone in **Room chat**.
4. To head to class together, have one person choose **Walk to a building**, select a destination and press **Walk**. Others can choose **Walk together** next to the leader’s name to follow them along outdoor paths. Click the remaining distance or take over movement to cancel a route.
5. Choose **Leave** to return to the map. After a brief network loss the viewer attempts to reconnect. Rejoining places you near the Student Centre again.

**Each room holds up to 20 visitors. Anyone with the invitation link can join.** Visitors see your nickname, optional details, avatar, virtual position and room messages. Profiles and student status are unverified. Avoid sharing personal contact details or student numbers. Messages have a 240-character limit. **Mute** hides someone’s messages and waves on your device. They can still see what you post.

Joining requires a network connection and uses no GPS, model key or AI request. The service keeps session state for active sockets, with no persistent profile or chat archive. New arrivals see no previous messages. People who received a message may keep their own copy.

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

From the repository root, follow the [build steps](../README.md#rebuild) and keep `npm run serve` running. In a second terminal, choose the check you need.

在仓库根目录按[构建说明](../README.md#rebuild)启动 `npm run serve`，另开终端按需运行以下命令。

```sh
node tools/check-live-protocol.mjs
npm run qa:live
npm run qa:live -- https://felixjiashengfu.github.io/utsc-digital-twin/
```

The first command checks the protocol offline. Each browser run opens separate desktop and phone sessions in a fresh room, tests movement, chat, invites and departure, and writes screenshots to `qa/`. Even the localhost preview uses the configured live WebSocket server.

第一条命令可离线检查房间协议。后两条分别测试本地预览和线上网站。每次浏览器测试用独立的桌面和手机会话加入新房间，检查移动、聊天、邀请和离开，并把截图写入 `qa/`。本地预览也会连接已配置的实时服务器。

`npm run qa:live-walk` checks a group invitation, nickname conflicts and two visitors walking towards IC together. 运行 `npm run qa:live-walk` 可验证邀请链接、重名提示和双人结伴前往 IC。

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
