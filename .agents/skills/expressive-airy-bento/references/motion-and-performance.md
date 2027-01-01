# 空间弹簧物理与 Android WebView 120fps 性能红线

顺滑高级的手感来自**克制的空间物理动效**和**零主线程重绘卡顿**，绝不是花哨晃眼的形变特效。

---

## 一、3 曲线标准运动体系（仅用于空间位移与透明过渡）

全站收敛为 **3 条标准令牌**，告别满屏散乱的 `cubic-bezier`：

| 运动令牌 | CSS 定义 | 适用场景 | 时长范围 |
| :--- | :--- | :--- | :---: |
| **`--eab-motion-enter`** | `280ms cubic-bezier(0.12, 0.9, 0.22, 1)` | 页面推入、Sheet 弹出、内容展开 | `240–320ms` |
| **`--eab-motion-exit`** | `180ms cubic-bezier(0.4, 0, 1, 1)` | 页面退场、Toast/浮层收起 | `150–200ms` |
| **`--eab-motion-spring`** | `340ms linear(...)`（轻阻尼平滑回落） | 底栏胶囊滑块追随、开关拨动、卡片拖拽回弹 | `300–380ms` |

### 必须避免的常见动效翻车
1. **严禁按钮/芯片/卡片按压圆角方圆跳变（Shape Morphing 禁区）**：
   - **绝对禁止**在普通按钮、筛选芯片、快捷入口卡片的 `:active` 或 `.active` 状态下过渡 `border-radius`（例如按下去从胶囊圆角缩成 `10px` 方角再弹回圆角）。在真机上看起来完全像抽风的 CSS Bug，极其难看且分散注意力。
   - 点击反馈保持克制干脆：仅用 `transform: scale(0.95–0.97)` + 轻微底色/透明度变化 + 轻触感震动即可。
2. **严禁蒙层与页面时长错拍**：路由切换时遮罩（scrim）的淡入/淡出时长必须与页面主体 `transform` 时长完全一致，消除页面停稳后蒙层慢半拍闪烁。
3. **严禁 Bottom Sheet 过冲漏底**：Sheet 展开/复位避免向上过冲把底边拉离屏幕；使用临界/轻阻尼曲线，并在 Sheet 底部加延伸裙边防露缝：
   ```css
   .sheet {
     margin-bottom: -48px;
     padding-bottom: calc(68px + var(--safe-bottom));
   }
   ```
4. **避免常驻无限循环空转动画**：静止的立绘/装饰元素避免常驻 `4s infinite` 动画加常驻 `will-change: transform`（在 120Hz 手机上白耗电量）；改为一次轻盈入场落位或交互触发反馈。

---

## 二、克制微交互配方

### 1. 按压微缩回弹（无圆角变形）
```css
.eab-pressable {
  transition: transform 120ms ease, background-color 140ms ease;
  -webkit-tap-highlight-color: transparent;
}
.eab-pressable:active {
  transform: scale(0.96);
}
```

### 2. 悬浮底栏滑块弹性追随
底部导航栏的选中胶囊背景用 `::before` 伪元素配合 `transform: translateX(...)` + `--eab-motion-spring` 驱动，仅走合成层位移，在 Android WebView 稳跑 120fps。

### 3. 无障碍动态降级
全局响应系统“减少动态效果”设置：
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

---

## 三、Android 手势导航与 Edge-to-Edge 原生协同

1. **绝不与 Android 10+ 系统边缘返回撞车**：
   - Android 全面屏手势默认占用左右边缘 `24–32dp`。在原生 Capacitor Android 环境下，WebView 内应自动禁用自定义左边缘滑动返回拦截（避免和系统手势双触发或被吞掉），交由原生 `OnBackPressedCallback` 统一接管。
2. **Edge-to-Edge 安全区沉浸（严防 Flex 压扁顶栏碰撞状态栏）**：
   - 顶部状态栏与底部导航条透明沉浸，页面内容通过 `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` 留白避让，冷启动背景色（HTML / Android `MainActivity` / `values-night/styles.xml`）必须与当前明暗画布严格同步（浅色 `#ffffff`、深色 `#0b0b0d`），彻底消除冷启动白闪/黑闪。
   - **真机必踩坑铁律**：在 `height: 100%; display: flex; flex-direction: column;` 的路由页里，所有带 `padding-top: calc(var(--safe-top) + ...)` 的吸顶顶栏（`position: sticky`）**必须同时写 `flex-shrink: 0;` 和 `min-height: calc(var(--safe-top) + 52px);`**！绝不可只写 `min-height: 52px` 漏掉 `flex-shrink: 0`——桌面浏览器 `--safe-top = 0px` 看不出来，但真机 `--safe-top ≈ 36–44px` 时 Flexbox 会把整条顶栏压扁回 `52px`，导致右上角按钮向上撞进状态栏、向下捅破底部分割线。

---

## 四、Android Chromium WebView 60/120fps 性能红线（P0 否决权）

| 渲染项 | 红线禁止（导致掉帧 / 发热 / 花屏） | 推荐高性能做法 |
| :--- | :--- | :--- |
| **`backdrop-filter: blur()`** | 全站禁止用于滚动容器、普通卡片、近不透明吸顶栏/底栏（在 Android WebView 中白耗合成层且易触发 GPU 光栅化花屏） | 全部改用干净实底表面（浅色 `#ffffff`、深色 `#141416` / `#2c2c2e`）+ `1px` 细边或轻阴影 |
| **`transition: box-shadow` 与阴影动画** | 禁止对 `box-shadow` 做过渡或 `@keyframes` 脉冲波纹（逐帧触发主线程 Paint） | 波纹动画改用 `::before` 伪元素做 `transform: scale()` + `opacity` 纯 GPU 合成 |
| **进度条宽度动画** | 禁止对进度条做 `transition: width`（触发主线程 Layout 重排） | 统一 `width: 100%; transform-origin: left center; transform: scaleX(...)` |
| **位置属性动画** | 禁止对 `top / bottom / left / right / height` 做过渡动画（如迷你播放器升降用 `transition: bottom`） | 全部改用 `transform: translate3d(...)` |
| **长列表重绘** | 禁止在 `50+` 项长列表中给每一行写大半径阴影 | 长列表行去阴影、用纯色表面 + `1px` 分隔线，并启用 `content-visibility: auto; contain-intrinsic-size: auto <h>px;` |
| **`will-change` 纪律** | 禁止给静止元素、全站卡片或悬浮栏常驻 `will-change: transform`（爆显存） | 仅在真实手势拖拽期间动态启用，结束后立刻释放 |
| **深色图片滤镜** | 禁止给多张高清立绘常驻运行 CSS `filter: brightness(...) saturate(...)` | 离线预生成对应 WebP 资源直接切换 `src` |
