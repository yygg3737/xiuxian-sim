# 修仙传代模拟器

网页单机修仙宗门传代模拟。垂直切片 M1–M5 已完成：模拟核心、网页界面、关系与传代、事件与兽潮、家族商城、存档与离线。

## 在线玩

https://yygg3737.github.io/xiuxian-sim/

推到 `main` 后，GitHub Actions 会跑类型检查和测试、打包，再把 `dist/` 推到 `gh-pages` 分支，GitHub Pages 从这个分支发布。

iPhone：用 Safari 打开网址 → 分享按钮 → 「添加到主屏幕」。

手机浏览器打开后可以「添加到主屏幕」，之后离线也能玩。存档在本机浏览器（IndexedDB），换设备用「宗门 → 存档」里的存档码。

## 运行

```bash
npm install
npm run dev                              # 本地打开网页版（手机同一局域网可访问 --host）
npm run build                            # 打包到 dist/，可直接放静态托管
npm run sim -- --seed 42 --years 200     # 自动推演 200 年，--verbose 看全部日志
npm test                                 # 单元测试 + 20 个种子各跑 200 年的验收
npm run typecheck
```

## 结构

| 路径 | 内容 |
| --- | --- |
| `src/data/*.json` | 境界、功法、建筑、名字表。加内容改这里，不用改代码 |
| `src/core/state.ts` | 开局、存档序列化 |
| `src/core/sim.ts` | `advanceMonth(state) → {state, report}`：每月结算（产出、派工、修炼、突破、寿元、招徒、继任） |
| `src/core/relations.ts` | 好感、性格相合相冲、道侣、生子与资质遗传、师徒、仇怨、殉情 |
| `src/core/events.ts` + `src/data/events.json` | 事件库：按条件选角色、选项效果、概率分支。加事件只改 JSON |
| `src/core/calamity.ts` | 兽潮：提前一年预警，按守山战力结算 |
| `src/core/shop.ts` + `src/data/shop.json` | 家族商城：气运点兑换道具，越买越贵 |
| `src/core/savecode.ts` | 存档码：压缩 + base64，导入时校验 |
| `src/ui/storage.ts` | 自动存档到 IndexedDB，读不了退回 localStorage |
| `public/sw.js` | 离线缓存 |
| `src/core/actions.ts` | 玩家操作：派工、换功法、升级建筑、选掌门、指婚 |
| `src/core/autoplay.ts` | 托管：按设置替玩家派工、换功法、处理事件 / 继任 / 兽潮 / 商城 / 建筑；命令行压测用全托管 |
| `src/core/sect.ts` | 内门 / 外门、收徒、远嫁（「提亲」事件）、单独托管 |
| `src/core/invariants.ts` | 数值健康检查 |
| `src/cli/run.ts` | 命令行推演 |
| `src/ui/` | 网页界面（React）：顶栏资源、时间流速（暂停 / 0.5× / 1× / 2× / 3×，日期按日走）和托管设置；关系图是主界面（`RelationGraph.tsx`：道侣并排、子女挂在父母下、徒弟挂在师父下，旁支和无牵连单独放；点人弹出操作面板 `PersonSheet.tsx`）；另有名册、宗门、商城、纪事；手机下方标签切换，电脑分栏 |

所有函数都是「旧状态 → 新状态」，不修改输入；随机数带种子，状态存在存档里，同一种子同一操作结果完全一样。

## 当前数值（第一版，可调）

| 境界 | 寿元 | 每小阶段修为 | 突破基础成功率 |
| --- | --- | --- | --- |
| 炼气 | 120 年 | 120 | — |
| 筑基 | 220 年 | 1500 | 55% |
| 金丹 | 500 年 | 5000 | 30% |
| 元婴 | 1000 年 | 15000 | 15% |

资质 50 的弟子每月约 1 点修为。自动推演 200 年的典型结果：20 多名弟子，大多是筑基，偶尔出一位金丹，历经 2–5 代掌门。
