# UTSC Digital Twin · 多伦多大学士嘉堡校区数字孪生

[**Explore in English**](https://felixjiashengfu.github.io/utsc-digital-twin/) · [**中文地图**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh) · [**Highland Creek relief**](https://felixjiashengfu.github.io/utsc-digital-twin/#lang=en&mode=relief&year=2026&date=2026-10-20&time=840) · [**去环境科学与化学楼**](https://felixjiashengfu.github.io/utsc-digital-twin/#lang=zh&mode=relief&year=2026&to=w660307913&fit=1&avoid=1&date=2026-10-20&time=840)

Explore the University of Toronto Scarborough in 3D, find a place between classes, or see how
far the ground drops from the main campus to Highland Creek. The map runs in the browser
with local three.js assets. Campus geometry is a snapshot from **October 2026**.

![Autumn view of the campus with the bilingual directory, walking tools, overview and timeline](preview.png)

## Meet the guides · 校园数字人

[**Mei · Student Centre**](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=mei) ·
[**Marcus · 环境科学与化学楼**](https://felixjiashengfu.github.io/utsc-digital-twin/?lang=zh&guide=marcus) ·
[**Olivia · Highland Creek**](https://felixjiashengfu.github.io/utsc-digital-twin/?guide=olivia)

Select a portrait pin or **Meet the guides**. Ask for a building code, coffee or a walking time.
Select a result to open the route. The location below each name takes you to the guide on a
campus path. These three fictional guides wave, blink and gesture, with optional browser speech.
The viewer only loads a full 3D model when you approach a guide or open a conversation.

点「校园数字人」或地图头像，试试「图书馆在哪儿？」或「去 EV 要多久？」。默认使用校园地图回答，
无需密钥。点「模型设置」可为每位向导单独接入模型，也可以共用一个接口。对话和设置在刷新后清除。

**[Model setup and examples · 模型接入指南](docs/guides.md)** covers OpenAI-compatible services,
Responses, Claude, Gemini, Ollama and custom JSON APIs. The public site has no embedded keys.
Use the optional local relay for long-lived keys or services without browser access.
For installed Ollama models, run `npm run serve:ollama` with Node 20+ or double-click
`Start-Campus-Guides.cmd` on Windows. This uses the checked-in build without an npm install.

<p align="center">
  <img width="75%" alt="Marcus shows the route to EV in Chinese" src="docs/campus-guide.png">
  <img width="21%" alt="Guide conversation on a phone" src="docs/guide-phone.png">
</p>

## Try a walk · 试走一条路线

1. Search for **ML** or **米勒**. From the UTSC bus loop, the model gives about **14 minutes** to
   Miller Lash House. Select **Show route** to see both endpoints. Share this view to fit the route automatically on another screen. Move over the elevation chart,
   drag it or use the arrow keys to trace the descent on the map.
2. Choose **Walk from here**, then search for **UTSC bus loop**. The return trip takes longer uphill.
   The chart follows the mapped path. Light connectors to the start and end are estimated separately.
3. Open **Walking options** to change the pace, exclude mapped stairs or reset to the bus loop.
   Try **EV** for a detour. If the filter disconnects a destination, the app clears the route and
   tells you. **Avoid stairs does not certify an accessible route.** Confirm entrances, slopes,
   indoor access and closures locally.

在搜索框里输入 **ML**，点「路线全览」查看公交总站至米勒·拉什宅邸的路线。沿海拔图移动可以在地图上找到对应位置。
点「从这里出发」，再搜索「公交总站」就能比较上下坡用时。「避开楼梯」只会排除地图已标注的台阶，无法保证无障碍通行。
选择 **EV** 可以查看绕行效果。当前数据里，避开楼梯后总站到 **ML** 的路线不连通。

<p align="center">
  <img width="75%" alt="从 UTSC 公交总站到米勒·拉什宅邸的路线和海拔剖面" src="docs/walk-zh.jpg">
  <img width="21%" alt="Mobile route overview" src="docs/phone.jpg">
</p>

## Explore the map · 地图功能

| Tool | How to use it |
| --- | --- |
| Find a place | Search across 45 named building records, 79 services and stops, and 26 parks, parking areas and other landmarks. Exact building codes come first. Search by name, category or address in either interface. |
| Plan between classes | Choose **Nearest first** to rank by walking time. Use **Set start** and pick a search result or map label. **Walk-time map** updates with the origin, pace and stair filter. |
| Save and share | Star a place to store it on this device. **Share** creates a link with the camera, layers, time, language, destination and walking settings. Manually chosen pins are included. GPS origins and the associated camera position are omitted. Saved places stay local. |
| Read the terrain | **Relief** hides the tree canopy and draws contours every 5 m. Hover to read the ground elevation. Return to another view to restore the previous tree setting. |
| Compare scenes | Jump to the core, north campus or valley. On desktop, click the north-up inset to move the camera. Use the eye button or **F** to hide panels. |
| Change the light | Choose a season for an afternoon view, then try noon, sunset or night. **Now** returns to Toronto time. Weather is current even when the date is simulated. |

![The Highland Creek ravine with 5 metre contours and a terrain elevation legend](docs/relief.jpg)

## Model and data

- **Campus.** The model contains 53 campus building records, including Harmony Commons (2023),
  the Sam Ibrahim Building (2024), Indigenous House, the Garron Health Sciences Complex (SAMIH)
  and the Retail and Parking Commons. The surrounding neighbourhood includes about 3,000 buildings,
  32,000 trees, roads, paths and Highland Creek.
- **Terrain.** The Government of Canada’s HRDEM lidar terrain (2 m) is resampled to a 4 m mesh.
  The same ground surface supports buildings, point picking, contour lines and elevation readings.
- **Camera.** Wheel, pinch and button zoom ease toward the target. The cursor stays over the same
  ground point as you zoom. The browser tests measure cursor drift and the largest fraction of
  a wheel zoom carried by one frame. Render resolution adapts to slow devices.
- **Walking times.** Tap a building, path or open spot for a route from the selected start.
  Drag the green pin, choose **Walk from here**, or opt into device location. The network contains
  2,257 junctions and 3,132 segments, including sidewalks, stairs and indoor paths. Tobler’s hiking
  function accounts for the slope. The 3.5 and 6 km/h settings scale time relative to the nominal
  5 km/h pace. Estimates exclude waiting at crossings. The network stays at the snapshot date
  during timeline playback.
- **Lighting.** Solar position is computed for Toronto local time. The model shows shadows,
  sunrise, sunset, illuminated windows and seasonal foliage. The weather widget uses Open-Meteo.
- **History.** Compare building functions, heights and opening years. Play the 1962–2026 timeline
  or take the guided tour of five recent buildings.
- **Building details.** Cards show map codes, opening years, floors, height sources, footprints,
  ground elevations, architects and descriptions where known. Links such as `#IC` open a building.
  The base URL defaults to English. Use the language switch or `?lang=zh` for Chinese.

Published heights include SAMIH (32 m), Sam Ibrahim Building (27.1 m) and Retail and Parking Commons
(23.5 m). Other heights come from OpenStreetMap floor counts (4.0 m per floor, 3.1 m in residences)
or estimates. Trees within woodland are placed procedurally. Individually mapped trees retain
their recorded positions. Window patterns, roof seams, glass reflections and street lights
are illustrative.

## Layout

```
tools/fetch.mjs      download OpenStreetMap (Overpass) and the HRDEM terrain into data/raw/ (not in git)
tools/curated.mjs    checked facts per building: codes, names in both languages, years, descriptions, sources
tools/process.mjs    project, clean and classify → data/campus.json + data/terrain.bin
tools/build.mjs      copy src/ and data/ into dist/ with content-hashed URLs
tools/serve.mjs      local static server for dist/
tools/qa.mjs         automated browser checks (headless Chrome): language default, zoom smoothness,
                     picking, walking routes, timeline, phone layout; writes qa/report.json and screenshots
tools/check.mjs      graph, routing, catalogue, link and elevation checks without a browser
tools/qa-explore.mjs browser checks for search, saved places, terrain, routing, sharing and small screens
tools/qa-guides.mjs   guide, model settings, privacy and mobile checks using simulated API responses
tools/guide-relay.mjs optional same-origin, loopback-only local model gateway
tools/preview.mjs    capture preview.png and the screenshots in docs/
src/                 app.js, controls.js (camera), world.js (scene), atlas.js (relief and inset),
                     routing.js (graph), walk.js (overlays), profile.js, directory.js, share.js,
                     sky.js, labels.js, i18n.js
src/vendor/          three.js r170 (MIT), served from the site itself so no CDN is needed
src/guides/          locally served rigs, portraits, campus backdrops and character licences
src/guide*.js        guidebook, actors, bilingual UI and text model adapters
dist/                the published site; .github/workflows/pages.yml deploys it on every push to main
```

## Rebuild

The processed dataset and built site are included. For a local preview with **Node 20+**, run
the following in the repository root. The browser checks use installed Google Chrome. Set
`CHROME` to a custom executable if needed.

```sh
npm install --no-package-lock
npm run build
npm test
npm run serve                         # http://localhost:8642/
```

In a second terminal, run `npm run qa`, `npm run qa:explore` and `npm run qa:guides`. Screenshots go to `qa/`.
To exercise a local Ollama relay, use `node tools/qa-guides.mjs http://127.0.0.1:PORT/ --live-ollama`
with the port printed at startup.
Run `node tools/preview.mjs` to refresh the images in this README.
Commit the rebuilt `dist/` with changes to the viewer. The build gives the entire module graph a shared
release hash so that an updated dependency cannot leave cached parent imports pointing to old code.

### Optional data rebuild with Deno

The following commands fetch fresh upstream data. This can change the October snapshot.
Skip fetch and process to keep the included data.

```sh
deno install                                  # geotiff, playwright-core
deno run -A tools/fetch.mjs                   # raw OSM + terrain → data/raw/
deno run -A tools/process.mjs                 # → data/campus.json, data/terrain.bin
deno run -A tools/build.mjs                   # → dist/
deno run -A tools/serve.mjs                   # http://localhost:8642/
deno run -A --unsafe-proto tools/qa.mjs       # camera, walk, languages, desktop and phone
deno run -A --unsafe-proto tools/qa-explore.mjs
```

## Controls

Click or tap anywhere for the walking time · drag to pan · right-drag (or Shift/Ctrl-drag) to rotate and tilt · scroll or pinch to zoom ·
double-click to zoom in · two-finger twist to rotate · arrow keys pan, `+`/`-` zoom, `Q`/`E` rotate ·
`/` focuses search · `F` toggles panels · `Esc` closes the current interaction.

## Data and licences

- Map data © OpenStreetMap contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/);
  the derived dataset in `data/campus.json` (and in `dist/`) is likewise available under the ODbL.
- Terrain: Natural Resources Canada, High Resolution Digital Elevation Model (HRDEM). Contains
  information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).
- Building codes from the UTSC campus map (v18, 2024); the facts in `tools/curated.mjs` list their sources.
- Live weather from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
- three.js © three.js authors, MIT licence (`src/vendor/THREE-LICENSE.txt`).
- The three guides use the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox)
  and motion capture via [Avatar Studio](https://github.com/memoriesrohit/avatar-studio/tree/2fd9ec82fbe1613d40ae38aadcca3f410725f740).
  Both are MIT licensed. See [notices and source models](src/guides/LICENSE.txt).
  The guide portraits are renders of those rigs. Their backgrounds are views of this campus model.

Unofficial project, not affiliated with the University of Toronto.
