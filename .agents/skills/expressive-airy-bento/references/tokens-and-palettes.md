# 色彩、清爽明暗分层与零开销清透光感规范

本规范核心目标：**浅色清透干净不发脏，深色纯正中性灰不发闷，文字清晰易读，且在 Android WebView 上零 GPU 浪费**。

---

## 一、明暗表面层级原则（实机耐看优先于纸面理论）

### 1. 浅色模式：纯净亮白为主体，主题色只点缀氛围与交互
- **严禁整屏糊淡蓝/彩灰底**（如全页铺 `#ebf3fc` / `#e6f0fb` 再叠大量带边卡片，真机观感会发灰发脏、压抑清爽感）。
- **正确分层**：
  - **顶部氛围区**：可用极浅天光渐变（如 `#f3f9ff → #ffffff`）或柔和晴空插画自然过渡到纯白。
  - **页面主基底（L0）**：纯净亮白（`#ffffff`）或极微透白（`#f8fbff → #ffffff`），让视觉呼吸感拉满。
  - **标准卡片（L1）**：纯白 `#ffffff` + 极淡轮廓细边（`rgba(15, 23, 42, 0.06–0.08)`）+ 轻量柔和卡片阴影（仅首页/重点卡片保留，长列表行去阴影）。
  - **次级胶囊 / 轨道 / 输入框（L2）**：极浅柔雾底（`#f4f8fc` 或 `#f1f5f9`），干净轻盈不抢眼。
  - **底部悬浮栏 / 弹窗（L3）**：纯白 `#ffffff` 实底（零 `backdrop-filter` 开销）+ 柔和悬浮投影，干净利落。

### 2. 深色模式：默认纯正中性深灰（Neutral Charcoal / Obsidian）
- **严禁盲目把整个深色界面刷成蓝靛色**（如 `#0b0f1a / #182032 / #212b42`）。纯正的 **Apple 中性深灰阶梯**在 OLED 手机屏幕上最干净、最护眼、最百搭彩色插画与语义徽章：

| 层级 | 语义角色 | 深色推荐值（纯正中性深灰） | 浅色推荐值（纯净亮白） | 典型载体 |
| :--- | :--- | :---: | :---: | :--- |
| **L0 · Canvas** | 底层画布 / 页面背景 | `#0b0b0d` / `#111113` | `#ffffff`（顶部可微透 `#f3f9ff`） | 全局页面底 |
| **L1 · Surface** | 标准内容卡片 / 列表 | `#1c1c1e` | `#ffffff` | 卡片、列表容器、闪卡 |
| **L2 · Subtle / Track** | 次级胶囊 / 分段轨底 / 输入框 | `#141416`（轨底）/ `#232326`（胶囊） | `#f2f6fa` / `#f4f8fc` | 分段轨道、未选中芯片、输入框 |
| **L3 · Elevated / Selected** | 抬升浮层 / 分段选中块 / 悬浮 TabBar | `#2c2c2e`（浮层）/ `#36363a`（选中块） | `#ffffff` | 底部悬浮栏、Bottom Sheet、分段选中滑块 |

- **解决深色糊成一团的正确方式**：不是给底色灌蓝，而是在**中性深灰内部拉开清晰亮度台阶**——例如分段控件轨底用 `#141416`、选中滑块用 `#36363a`（亮度比轻松达 `≥ 1.6×`），卡片用 `#1c1c1e` + `1px` 极细冷白微光边 `rgba(255, 255, 255, 0.085)`，层级瞬间通透立体。
- **例外**：只有当某个产品的核心品牌视觉本身就是彩底暗夜风（且用户明确要求）时，才使用低饱和偏色暗底；绝不把纯正中性深灰判成缺陷。

---

## 二、对比度与品牌主色准则（理性合规，拒绝把主按钮压成政务蓝）

1. **正文、辅助说明与语义徽章文字（严格执行 WCAG 2.1 AA）**：
   - 主正文文字 `≥ 10:1`（浅色 `#112036` / `#172033`；深色 `#f5f5f7`）。
   - 次级正文与辅助说明文字（Muted / Subtle）在对应表面上 **`≥ 4.5:1`**。
   - 语义高亮文字（如收藏金、警告橙、正向绿、错误红）作为小字使用时必须压实可读：浅色模式严禁把亮黄 `#f59e0b` 直接印在白底上，应使用可读琥珀棕（如 `#9a5200`）；深色模式释放柔和暖亮金（如 `#ffc678`）。
2. **主 CTA 大按钮的色彩平衡（拒绝一刀切压暗成政务深蓝）**：
   - 类似 `50–52px` 高、`17px Bold` 白字的醒目主按钮属于大号图形化主焦点击发区。
   - 浅色模式下优先保持**清透、轻盈、充满阳光感的品牌亮色渐变**（如 `#34beff → #0d92ea`），可搭配极轻微字底投影（如 `0 1px 2px rgba(0, 60, 120, 0.16)`）强化字形锐度；**严禁为了机械硬凑小字 `4.5:1` 标准，把主按钮压暗成沉闷笨重的银行/政务深蓝（如 `#0561b5`）**！
   - 深色模式下主按钮反过来应适当收敛亮度（如 `#2a5d8f → #1f4973` 配 `#e6effa`），避免夜间刺眼荧光。
   - 常规小号实心芯片/标签（如 `12–13px` 筛选选中态）则应保证干净高对比度（如 `#0c7cd5` 或 `#0969c7` 配白字 `≥ 4.5:1`）。

---

## 三、预设清爽色盘参考（浅色亮白 + 深色纯正中性灰）

### 默认参考：Clear Sky × Neutral Dark（晴空亮白 + 中性曜石深灰）
| Token | Light（干净亮白） | Dark（纯正中性深灰） | 用途 |
| :--- | :---: | :---: | :--- |
| `--eab-bg-canvas` | `#ffffff` | `#0b0b0d` | 全局底色 |
| `--eab-bg-page` | `linear-gradient(180deg,#f3f9ff 0%,#ffffff 34%)` | `linear-gradient(180deg,#111113 0%,#0b0b0d 100%)` | 页面背景（浅色仅顶部轻雾，主体纯白） |
| `--eab-bg-surface` | `#ffffff` | `#1c1c1e` | 标准卡片 / 列表面 |
| `--eab-bg-subtle` | `#f4f8fc` | `#232326` | 次级胶囊 / 输入框底 |
| `--eab-seg-track` | `#eef3f8` | `#141416` | 分段控件轨道底 |
| `--eab-seg-active` | `#ffffff` | `#36363a` | 分段控件选中块（深色清晰分层） |
| `--eab-bg-elevated` | `#ffffff` | `#2c2c2e` | 悬浮 TabBar / Bottom Sheet（零 blur 实底） |
| `--eab-dock-bg` | `#ffffff` | `#141416` | 顶部吸顶栏 / 底部固定 Dock |
| `--eab-cta-bg` | `linear-gradient(180deg,#34beff 0%,#0d92ea 100%)` | `linear-gradient(180deg,#2a5d8f 0%,#1f4973 100%)` | 大号主 CTA 按钮 |
| `--eab-accent-fill` | `#0b7ad6` | `#245787` | 小号实心选中芯片（白字清晰可读） |
| `--eab-accent-text` | `#0369a1` | `#72b8ff` | 品牌链接 / 选中文字 |
| `--eab-text-primary` | `#172033` | `#f5f5f7` | 主文字 |
| `--eab-text-secondary` | `#475569` | `#d6d6dc` | 次级正文 |
| `--eab-text-muted` | `#5d6b80` | `#a1a1aa` | 辅助说明 |
| `--eab-border-subtle` | `rgba(15, 23, 42, 0.08)` | `rgba(255, 255, 255, 0.085)` | 极细描边 |
| `--eab-border-specular` | `rgba(255, 255, 255, 0.92)` | `rgba(255, 255, 255, 0.07)` | 顶边 1px 微光内描边 |

其他品牌色相（鼠尾草绿 / 暖珊瑚橙 / 柔和靛紫）同样遵循该结构：**固定纯白浅底与中性深灰暗底**，仅替换 `--eab-cta-bg`、`--eab-accent-fill`、`--eab-accent-text` 及顶部极浅氛围光晕即可，永不把页面底色染脏。

---

## 四、零开销清透卡片与阴影配方（不卡 Android WebView）

### 1. 卡片阴影分级（区分重点卡 vs 长列表）
- **首页/焦点卡片**：纯白（或 `#1c1c1e`）+ `1px` 极淡边框 + 轻盈柔和阴影（避免脏黑大面积扩散）：
```css
.eab-card {
  background: var(--eab-bg-surface);
  border: 1px solid var(--eab-border-subtle);
  border-radius: var(--eab-r-lg);
  box-shadow:
    inset 0 1px 0 var(--eab-border-specular),
    0 4px 14px rgba(15, 45, 90, 0.05);
}
```
- **50+ 项长滚动列表行（词库 / 文法 / 记录）**：**零外阴影**，仅用纯色表面 + `1px` 轻底边或极淡边框，并加 `content-visibility: auto`，彻底消除滚动重绘卡顿。

### 2. 彻底摒弃无意义的 `backdrop-filter: blur()`
- 在 Android WebView 里，**不要**在顶部导航栏、底部 Dock、卡片或 `0.92–0.98` 近不透明背景上挂 `backdrop-filter: blur()`（视觉几乎看不出毛玻璃，却白白拉高 GPU 合成开销甚至在低端机/模拟器引发花屏）。
- 顶部吸顶栏、底部 Dock 与悬浮胶囊直接用干净实底（浅色 `#ffffff`、深色 `#141416` / `#2c2c2e`）+ `1px` 极淡分隔线或轻阴影，省电、锐利、零花屏。

---

## 五、开箱即用 CSS Token 最小骨架

```css
:root {
  --eab-bg-canvas: #ffffff;
  --eab-bg-surface: #ffffff;
  --eab-bg-subtle: #f4f8fc;
  --eab-seg-track: #eef3f8;
  --eab-seg-active: #ffffff;
  --eab-bg-elevated: #ffffff;
  --eab-dock-bg: #ffffff;

  --eab-cta-bg: linear-gradient(180deg, #34beff 0%, #0d92ea 100%);
  --eab-cta-ink: #ffffff;
  --eab-accent-fill: #0b7ad6;
  --eab-accent-text: #0369a1;
  --eab-accent-soft: #e6f4ff;

  --eab-text-primary: #172033;
  --eab-text-secondary: #475569;
  --eab-text-muted: #5d6b80;

  --eab-border-subtle: rgba(15, 23, 42, 0.08);
  --eab-border-specular: rgba(255, 255, 255, 0.92);
  --eab-divider: rgba(15, 23, 42, 0.065);

  /* 4-Level Concentric Radii */
  --eab-r-sm: 10px;
  --eab-r-md: 16px;
  --eab-r-lg: 20px;
  --eab-r-xl: 28px;
  --eab-r-pill: 999px;

  /* Spatial Motion Tokens (NEVER animate border-radius on button tap) */
  --eab-motion-enter: 280ms cubic-bezier(0.12, 0.9, 0.22, 1);
  --eab-motion-exit: 180ms cubic-bezier(0.4, 0, 1, 1);
  --eab-motion-spring: 340ms linear(
    0, 0.154, 0.445, 0.715, 0.904, 1.008, 1.049, 1.053,
    1.040, 1.024, 1.011, 1.003, 0.998, 0.997, 1
  );
}

[data-theme="dark"] {
  --eab-bg-canvas: #0b0b0d;
  --eab-bg-surface: #1c1c1e;
  --eab-bg-subtle: #232326;
  --eab-seg-track: #141416;
  --eab-seg-active: #36363a;
  --eab-bg-elevated: #2c2c2e;
  --eab-dock-bg: #141416;

  --eab-cta-bg: linear-gradient(180deg, #2a5d8f 0%, #1f4973 100%);
  --eab-cta-ink: #e6effa;
  --eab-accent-fill: #245787;
  --eab-accent-text: #72b8ff;
  --eab-accent-soft: #1e354f;

  --eab-text-primary: #f5f5f7;
  --eab-text-secondary: #d6d6dc;
  --eab-text-muted: #a1a1aa;

  --eab-border-subtle: rgba(255, 255, 255, 0.085);
  --eab-border-specular: rgba(255, 255, 255, 0.07);
  --eab-divider: rgba(255, 255, 255, 0.065);
}
```
