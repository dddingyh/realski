# RealSki

网页单板滑雪，两种玩法：只用一台手机（屏幕和单板都是它），或电脑显示雪场、手机当单板。纯静态网站，无需构建。

## 运行

```bash
python3 -m http.server 8000     # 打开 http://localhost:8000/ ，键盘可玩
```

手机体感需要 HTTPS（浏览器只在安全上下文开放陀螺仪）。用 GitHub Pages 部署（Settings → Pages → Deploy from a branch → `main` / root），再用手机扫游戏里的二维码。

## 只用手机玩

手机直接打开游戏网址就会进入这个模式（`?handheld=1` / `?handheld=0` 可强制开关）。先打开手机的竖屏锁定。

- 像方向盘一样左右转 = 立刃；屏幕往前倒 = 压板头，往回收 = 压板尾；右下角“刹车”按住 = 横板急停。
- 画面会反向转动，让地平线保持水平（可在菜单关掉）；手机拿得越平转得越少，前后俯仰不会让画面转。开始时的姿势记为“放平”，可随时重设。
- 默认灵敏度 180%、转向辅助 60%，比电脑模式更容易。帧率不够时自动降低分辨率。
- 没有陀螺仪或没授权时，自动改为手指拖动。

## 电脑 + 手机的操作

| 手机（屏幕朝上，顶端 = 板头） | 键盘 | 单板动作 |
|---|---|---|
| 左右倾斜 | ← → | 立刃。左脚在前时，右 = 前刃，左 = 后刃 |
| 前后俯仰 | ↑ ↓ | 重心压板头 / 板尾 |
| 水平转动 | Q E | 拧板，用来搓雪和急停 |

`V` 换视角，`F` 显示受力箭头（红 = 速度，蓝 = 重力，绿 = 雪面反力），`R` 重来，`Esc` 菜单。

- **刹车**：一直往一侧倾斜，板会转到横向并停下；或者快速把手机转横再立刃。
- **停住后再出发**：放平手机并压板头，板头会往山下落；或往山下一侧倾斜。

- **摔倒**：右下角的“平衡”条掉光就会摔。变红时手机会震动（iPhone 不支持），放慢动作可以救回来。

## 雪场与人物

- **北京南山 · 真实雪场**（默认）：用公开数据重建的真实地形、36 条雪道、3 条吊椅缆车和 20 条魔毯/拖牵。可以自由滑、坐缆车、滑道外；点小地图可从任意雪道开始。快捷键 `M` 地图，`Enter` 坐缆车 / 蹬板 / 快进。
- **整座山**：虚构，1750 m 长，落差约 500 m。另有四条短雪道。
- 人物有**卡通**和**写实**两种，菜单里切换。菜单里的“看全山”“看人物”可拖动旋转。
- 人物由代码雕刻：`tools/build_rider.mjs`（写实）、`tools/build_toon.mjs`（卡通）、`tools/sdf.mjs`（公用），骨骼比例在 `src/view/rig.js`。改动后重新运行对应脚本。

### 添加真实雪场

在 `tools/build_resort.py` 的 `RESORTS` 里加一项（中心经纬度、范围、雪道宽度），运行 `python3 tools/build_resort.py <id>`，再到 `src/sim/terrain.js` 的 `RUNS` 加入口。数据来源与许可：

- 雪道、缆车、建筑：OpenStreetMap 贡献者（ODbL），经 Overture Maps
- 高程：Copernicus GLO-30，© DLR e.V. 2010–2014、© Airbus Defence and Space GmbH 2014–2018，由欧盟和 ESA 提供
- 树木：Meta / WRI Canopy Height（CC BY 4.0）

精度限制：高程网格 30 m，小起伏会被抹平，陡坡会比现实略缓；雪道宽度是按类型估计的；猫跳、波浪和跳台的形状是示意；默认全山有自然雪覆盖。不是雪场官方产品，不能用于真实滑行导航。

## 结构

| 路径 | 内容 |
|---|---|
| `src/sim/` | 地形、单板物理、演示骑手（不依赖 DOM） |
| `src/view/` | three.js 雪场、骑手（反向运动学）、雪痕、雪雾 |
| `src/handheld.js` | 只用手机的模式：传感器授权、画面水平补偿、手指操作 |
| `src/controller.js`, `src/attitude.js` | 手机页、手机姿态 → 单板姿态 |
| `src/net/` | 连接层，来自 realtennis（PeerJS / BroadcastChannel） |
| `docs/PHYSICS.md` | 物理模型、简化和可调参数 |

## 测试

```bash
node tests/physics.mjs && node tests/fall_pose.mjs && node tests/attitude.test.mjs
node tests/brake.mjs && node tests/resort.mjs
node tests/e2e_resort.mjs     # 南山：缆车、地图、道外、手机性能
node tests/e2e_handheld.mjs   # 只用手机的模式
node tests/e2e.mjs            # 需要 Playwright + Chromium
```

## 已知限制

- 还没有在真手机上试过；自动测试用的是合成的陀螺仪数据。
- 手机和电脑通过 PeerJS 公共信令服务器配对，公司网络或对称 NAT 下可能连不上，建议同一 Wi-Fi。
