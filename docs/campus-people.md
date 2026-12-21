# Campus characters · 校园人物

[Live campus · 多人校园](live.md) · [Asset credits · 素材署名](../src/guides/LICENSE.txt)

| Character · 角色 | Base model · 底模 | Design · 造型 |
| --- | --- | --- |
| Nora · 户外社团 | `mei.glb` | Quilted vest, knit cap, glasses and hiking pack · 绗缝马甲、针织帽、圆眼镜和登山包 |
| Eli · 校园电台 | `marcus.glb` | Short curls, headphones, varsity jacket and sling bag · 短卷发、耳机、校队夹克和斜挎包 |
| Iris · 艺术专业校友 | `olivia.glb` | Beret, scarf, brooch and sketchbook satchel · 贝雷帽、围巾、胸针和画册包 |

## Rebuild the models · 重新生成人物

The site includes all three GLBs and portraits. Blender is optional for playing or building the site.
To edit the models, run [blender-people.py](../tools/blender-people.py) from the repository root with
Blender 5.2 (tested with 5.2.3). Its bundled Python, NumPy, glTF importer and WebP support are sufficient.
The script runs offline and requires a background process so it leaves any open Blender document untouched.

网站已包含模型和头像，运行及构建网站无需安装 Blender。要调整人物造型，可在仓库根目录运行以下命令。
脚本使用 Blender 5.2 自带的 Python、NumPy、glTF 导入器和 WebP 支持，离线在独立后台进程里工作。

```sh
blender --background --factory-startup --python-exit-code 2 --python tools/blender-people.py -- --blend outputs/UTSC-Campus-People.blend
```

On Windows PowerShell, replace `blender` with `& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'`
if Blender is outside your PATH. Omit the final `-- --blend …` for GLBs only.

Each run replaces `src/guides/nora.glb`, `eli.glb` and `iris.glb`. The optional Blender file must have
a new filename. It contains three armatures, five action tracks per character and packed images.
Edits in the saved scene are independent of the script. Change `trek()`, `radio()` or `arts()` to make
a design change reproducible on the next build.

每次运行会更新 `src/guides/` 里的三份新人物 GLB，保留原底模。最后的 `-- --blend …` 可省略。
若指定新的文件名，脚本还会保存含三套骨骼、每人五段动作和内嵌贴图的可编辑场景。已有同名
`.blend` 时脚本会停止。要让改动可重复生成，请修改脚本中的 `trek()`、`radio()` 或 `arts()`。

## Refresh portraits · 更新头像

This optional step uses Node.js, the repository's `playwright-core` development dependency and a local Chrome
installation with WebGL. If dependencies are missing, run `npm install --no-package-lock`. Set `CHROME` to the
executable path if necessary. Build the site first so the renderer sees the latest rigs.

这个可选步骤需要 Node.js、项目开发依赖 `playwright-core` 和支持 WebGL 的本机 Chrome。
可用环境变量 `CHROME` 指定浏览器路径。先构建网站，再启动本地预览。

```sh
npm run build
npm run serve
```

In another terminal, use the loopback address printed by the server. The renderer writes transparent
336 × 336 WebP portraits to `src/guides/`. Rebuild to copy the portraits into `dist/` and refresh asset hashes.

在另一终端使用服务打印的本机地址。脚本会将透明背景的 336 × 336 WebP 头像写入 `src/guides/`。
再次构建后，新头像和对应的缓存版本号会写入 `dist/`。

```sh
node tools/render-companions.mjs http://localhost:8642/
npm run build
```

## Rig checks · 骨骼检查

Keep the single 80-joint skin, the `Body` expression targets, the five clips (`Idle`, `Walk`, `Talk`, `Think`, `Wave`)
and the scene's `extras.walkStride` in metres. The visitor preview recolours the single-material meshes
`CampusTop` and `CampusAccent`. Check the preview from the front and the back while walking and waving.

每个角色共用一套 80 关节骨骼。请保留 `Body` 表情、五段动作和以米为单位的 `extras.walkStride`。
玩家换色依赖 `CampusTop` 和 `CampusAccent` 两个单材质网格。修改后建议从正面和背面查看行走与挥手时的服饰贴合度。
