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
- 画面会反向转动，让地平线保持水平。开始时的姿势记为“放平”，可随时重设。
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
node tests/brake.mjs
node tests/e2e_handheld.mjs   # 只用手机的模式
node tests/e2e.mjs            # 需要 Playwright + Chromium
```

## 已知限制

- 还没有在真手机上试过；自动测试用的是合成的陀螺仪数据。
- 手机和电脑通过 PeerJS 公共信令服务器配对，公司网络或对称 NAT 下可能连不上，建议同一 Wi-Fi。
