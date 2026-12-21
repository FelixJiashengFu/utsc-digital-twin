# Campus characters · 校园人物

[Live campus · 多人校园](live.md) · [Asset credits · 素材署名](../src/guides/LICENSE.txt)

| Character · 角色 | Base model · 底模 | Design · 造型 |
| --- | --- | --- |
| Nora · 户外社团 | `mei.glb` | Quilted vest, knit cap, glasses and hiking pack · 绗缝马甲、针织帽、圆眼镜和登山包 |
| Eli · 校园电台 | `marcus.glb` | Short curls, headphones, varsity jacket and sling bag · 短卷发、耳机、校队夹克和斜挎包 |
| Iris · 艺术专业校友 | `olivia.glb` | Beret, scarf, brooch and sketchbook satchel · 贝雷帽、围巾、胸针和画册包 |
| Kai · 校友跑团 | `marcus.glb` | Track jacket, headband, running shoes and sports watch · 运动夹克、发带、跑鞋和运动腕表 |
| Lina · 咖啡师 | `mei.glb` | Braided bun, knotted bandana, apron and enamel pin · 盘发、头巾、围裙和咖啡杯徽章 |
| Theo · 乐队主唱 | `marcus.glb` | Swept hair, concert jacket and music motif · 偏分发型、演出外套和音符图案 |
| June · 校友 | `olivia.glb`, `mei.glb` | Short bob, headband, college knit and flat shoes · 短发、发箍、学院风针织衫和平底鞋 |
| Sam · 建筑摄影爱好者 | `marcus.glb` | Field cap, glasses, striped shirt and camera · 鸭舌帽、眼镜、条纹衬衫和相机 |

## Rebuild the models · 重新生成人物

The site includes the models and portraits. Blender is optional for playing or building the site.
Run [blender-people.py](../tools/blender-people.py) or [blender-neighbours.py](../tools/blender-neighbours.py) from the repository root with
Blender 5.2 (tested with 5.2.3). Its bundled Python, NumPy, glTF importer and WebP support are sufficient.
The script runs offline and requires a background process so it leaves any open Blender document untouched.

网站已包含模型和头像，运行及构建网站无需安装 Blender。要调整人物造型，可在仓库根目录运行以下命令。
脚本使用 Blender 5.2 自带的 Python、NumPy、glTF 导入器和 WebP 支持，离线在独立后台进程里工作。

```sh
blender --background --factory-startup --python-exit-code 2 --python tools/blender-people.py -- --blend outputs/UTSC-Campus-People.blend
blender --background --factory-startup --python-exit-code 2 --python tools/blender-neighbours.py -- --blend outputs/UTSC-Campus-Neighbours.blend
```

On Windows PowerShell, replace `blender` with `& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'`
if Blender is outside your PATH. Omit the final `-- --blend …` for GLBs only.

The first command replaces the GLBs for Nora, Eli and Iris in `src/guides/`. The second builds Kai,
Lina, Theo, June and Sam. Run either command independently. Both use the bundled base rigs and
share the mesh, skinning and studio helpers in `blender-people.py`. Each optional Blender file must have
a new filename. It contains one armature and five action tracks per character, plus packed images.
Edits in the saved scene are independent of the scripts. To reproduce a change, update the corresponding
design function in the script.

第一条命令更新 `src/guides/` 中 Nora、Eli 和 Iris 的 GLB，第二条更新 Kai、Lina、Theo、June 和 Sam。
两条命令可独立运行，均保留原底模。最后的 `-- --blend …` 可省略。
指定新的文件名时，脚本还会保存可编辑场景，每人有独立骨骼和五段动作，贴图内嵌在文件里。
已有同名 `.blend` 时脚本会停止。要让改动可重复生成，请修改脚本中对应的造型函数。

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

## On stage · 舞台乐队

The drummer and keyboard player are stage performers with articulated limbs. The
[performance module](../src/campus-band.js) samples the same 120 BPM clock as Theo,
steers each wrist and solves the elbow position. Drumsticks move with the grips,
cymbals rock after a strike and groups of white keys depress with the hands.
The GLB contains geometry and pivots. The viewer supplies the motion.

鼓手和键盘手在舞台上配合 Theo 演出。网页使用每分钟 120 拍的统一时钟，按手腕的位置计算肘部角度。
鼓槌随手挥动，镲片受到敲击后摆动，琴键随手指落下。GLB 保存几何与转轴，网页实时计算动作。

To rebuild the [instruments and players](../tools/blender-band.py) and save a studio scene, run
the following command. 以下命令重新生成乐器和演奏者，并另存可编辑的静态建模场景。

```sh
blender --background --factory-startup --python-exit-code 2 --python tools/blender-band.py -- --blend outputs/UTSC-Campus-Band.blend
```

For an animated Blender preview, append `--frames-stdin` and pipe a JSON array of poses to the script.
Sample `update(frame / 12)` for frames 0 through 96, including the repeated closing pose. After each
update call `group.updateMatrixWorld(true)` and record each moving object's name and local
`matrix.toArray()` as key and value in the pose object. The resulting four-second preview runs at 24 fps.

要在 Blender 中播放动作，可在命令末尾追加 `--frames-stdin`，通过标准输入传入 JSON 姿势数组。
以 24 帧每秒采样四秒，包含末尾重复的第一帧。每帧调用 `update(frame / 12)` 和
`group.updateMatrixWorld(true)` 后，按物件名称记录局部矩阵 `matrix.toArray()`。
