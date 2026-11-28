<div align="center">

# 食刻 · CalSnap

**拍照即识热量 · 专为中餐与国人饮食习惯打造的免费开源 AI 热量记录 App**

*Snap-to-track AI calorie & macro tracker tailored for Chinese cuisine — zero subscriptions, local-first privacy, out-of-the-box AI vision.*

<p>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.2.0"><img src="https://img.shields.io/badge/Release-v1.2.0-10B981?style=flat-square" alt="Release v1.2.0" /></a>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.2.0/CalSnap-android.apk"><img src="https://img.shields.io/badge/Android-APK%20直装-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android APK" /></a>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.2.0/CalSnap-ios-unsigned.ipa"><img src="https://img.shields.io/badge/iOS-IPA%20侧载-18181B?style=flat-square&logo=apple&logoColor=white" alt="iOS IPA" /></a>
  <img src="https://img.shields.io/badge/PWA-支持添加到主屏幕-5A0FC8?style=flat-square" alt="PWA" />
  <img src="https://img.shields.io/badge/定价-零订阅费%20Free-F59E0B?style=flat-square" alt="零订阅费" />
</p>

</div>

---

## 立即下载安装（Releases）

> **开箱即用**：官方预编译 Release 安装包已内置智谱视觉大模型服务，**下载安装后无需注册账号、无需填写 API Key**，打开即可直接拍照识别热量！

| 平台 | 下载链接（v1.2.0） | 安装说明 |
| :--- | :--- | :--- |
| **Android（安卓）** | **[下载 `CalSnap-android.apk`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.2.0/CalSnap-android.apk)** | 下载后直接点击安装（允许“安装未知来源应用”即可） |
| **iOS（iPhone / iPad）** | **[下载 `CalSnap-ios-unsigned.ipa`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.2.0/CalSnap-ios-unsigned.ipa)** | 支持 **Sideloadly / AltStore / SideStore / 爱思助手** 免 $99 开发者费侧载安装，详见 [MOBILE_BUILD.md](./MOBILE_BUILD.md) |
| **全部历史版本** | **[查看最新 Release](https://github.com/pluto10072/calsnap-food-calorie-app/releases/latest)** · **[GitHub Releases 总览](https://github.com/pluto10072/calsnap-food-calorie-app/releases)** | 查看所有版本更新包与校验信息 |

---

## 界面预览

<table align="center">
  <tr>
    <td align="center">
      <img src="./docs/screenshots/01-home-light.png" width="240" alt="首页仪表盘（浅色）" /><br />
      <sub><b>首页仪表盘（浅色）</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/02-meal-review.png" width="240" alt="多菜品核对与用油/份量微调" /><br />
      <sub><b>多菜品核对与用油/份量微调</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/03-analytics.png" width="240" alt="7/30 天热量趋势与体重分析" /><br />
      <sub><b>7/30 天热量趋势与体重分析</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="./docs/screenshots/04-foods.png" width="240" alt="144+ 中餐本地食库" /><br />
      <sub><b>144+ 中餐本地食库</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/05-settings.png" width="240" alt="开箱即用 AI 与精简设置页" /><br />
      <sub><b>开箱即用 AI 与精简设置页</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/06-home-dark.png" width="240" alt="首页仪表盘（深色 OLED）" /><br />
      <sub><b>首页仪表盘（深色 OLED）</b></sub>
    </td>
  </tr>
</table>

---

## 核心特性

- **开箱即用 · 三模型智能容灾拍照识图**：内置智谱免费视觉模型（`GLM-4.6V-Flash` → `GLM-4.1V-Thinking-Flash` → `GLM-4V-Flash` 高峰期自动容灾切换），国内直连稳定高速；拍一张中餐合照即可拆分为多道独立菜品并估算克重、热量、蛋白质、碳水、脂肪与膳食纤维。
- **中餐特色「用油量」与份量微调**：每道菜支持一键切换 **少油清淡 / 正常家常 / 重油外卖** 并支持 `0.5x–2x` 份量倍率与克重精调，解决中餐隐形烹调油估算难题。
- **AI 一句话修正（Fix Result）**：识别有偏差？直接说一句“米饭只吃了一半”或“去掉那碗汤，加一杯无糖美式”，AI 自动重新核算整餐营养。
- **四种丝滑记餐方式**：拍照识图、相册选图、自然语言文字记餐（无网时也可通过本地词库解析）、内置 **144+ 常见中餐食库**秒搜收藏与自定义食物。
- **趋势复盘与科学目标**：内置 Mifflin-St Jeor BMR/TDEE 计算器、7/30 天热量柱状图、三大营养素占比圆环、饮水快捷打卡与体重 BMI 曲线。
- **100% 本地优先隐私存储**：全部饮食、体重、饮水与缩略图均仅保存在设备本地 IndexedDB 中，支持一键 **JSON 完整备份/恢复** 与 **Excel 兼容 UTF-8 BOM CSV 导出**。
- **全平台原生与 PWA 体验**：提供 Capacitor 8 原生 Android APK / iOS IPA 安装包，也支持网页版添加到主屏幕，浅色与深色 OLED 主题自适应。

---

## 版本更新记录（Changelog）

### [`v1.2.0`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.2.0)
- 精简「数据备份与隐私」设置页（去除冗余说明小字，仅保留清爽单行标题与快捷操作）。
- 开放公开 GitHub Release 直接下载 Android APK 与 iOS IPA 预编译安装包。
- 全端版本号升级至 `1.2.0`（Android `versionCode 3` / iOS `build 3`）。

### [`v1.1.0`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.1.0)
- 开箱即用升级：内置智谱识图服务，用户安装后无需注册或填写 API Key，打开即拍。
- 设置页新增「已内置 · 开箱即用」状态卡片与一键「检测识图服务」，高级折叠项仍支持更换自定义 API Key。
- 全端版本号升级至 `1.1.0`（Android `versionCode 2` / iOS `build 2`）。

### [`v1.0.2`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.0.2)
- 默认视觉模型升级为智谱新一代免费模型 `GLM-4.6V-Flash`。
- 新增饭点高峰期三模型自动容灾切换（`glm-4.6v-flash` → `glm-4.1v-thinking-flash` → `glm-4v-flash`）与 `<think>` / `<|begin_of_box|>` 推理标签自动清理。

### [`v1.0.1`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.0.1)
- 移除繁琐的多模型厂商选择与离线演示模式，统一内置智谱免费视觉模型并优化多模态接口兼容。
- 支持通过 `VITE_ZHIPU_API_KEY` 在构建期按需注入默认密钥。

### [`v1.0.0`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.0.0)
- 首个正式版发布：Cal AI 极简风仪表盘、拍照多菜品拆解与中餐用油/份量微调、144+ 中餐食库、7/30 天饮食与体重趋势图表、本地 IndexedDB 与 JSON/CSV 备份，以及 Capacitor 8 Android APK / iOS IPA 原生打包支持。

---

## 源码自行构建、本地开发与 PWA 部署

> **普通用户无需折腾本节**：直接前往 [GitHub Releases](https://github.com/pluto10072/calsnap-food-calorie-app/releases/latest) 下载预编译安装包即可**零配置开箱即用**。

如果你希望自行拉取源码二次开发、本地运行或自己部署网页版 / PWA：

### 1. 配置识图密钥（源码构建二选一）
- **方式 A（应用内填写，最简单）**：访问 [智谱开放平台 · API Keys 控制台](https://www.bigmodel.cn/usercenter/proj-mgmt/apikeys) 新建免费通用 API Key，在应用内 **「我的 → AI 拍照识图」** 粘贴保存即可（无需在网站单独选模型）。
- **方式 B（构建期预置）**：在项目根目录创建 `.env.local`（已被 `.gitignore` 忽略），写入：
  ```bash
  VITE_ZHIPU_API_KEY=你的智谱API_Key
  ```
  > **安全提示**：切勿将个人 API Key 提交到公开 GitHub 仓库。即便暂不配置 Key，内置 **144+ 中餐食库**、**离线文字记餐**、饮水与体重记录仍可完整使用。

### 2. 本地运行与手机局域网预览
环境要求：Node.js 18+

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（--host 允许同一 Wi-Fi 下的手机访问）
npm run dev -- --host
```

启动后终端会输出类似地址：
- 电脑访问：`http://localhost:5173`
- 手机预览：`http://192.168.x.x:5173`

> **提示**：网页版在非 `localhost` 环境下调用手机摄像头与安装 PWA 需要 **HTTPS**；原生 App 打包指南请参阅 [MOBILE_BUILD.md](./MOBILE_BUILD.md)。

### 3. 1 分钟免费部署网页版 / PWA（HTTPS）

- **Vercel（推荐）**：将仓库推送到 GitHub → 在 [Vercel](https://vercel.com/) 导入项目 → 框架自动识别为 **Vite** → 点击 **Deploy** 即可获得专属 HTTPS 地址。
- **Cloudflare Pages**：登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Pages** 关联仓库 → 构建命令填 `npm run build`，输出目录填 `dist`。

部署完成后在手机端安装为 PWA：
- **iPhone / iPad（Safari）**：打开 HTTPS 链接 → 点击底部 **分享按钮** → 选择 **「添加到主屏幕」** → **「添加」**。
- **Android（Chrome / Edge）**：打开 HTTPS 链接 → 点击右上角菜单 `⋮` → 选择 **「安装应用」 / 「添加到主屏幕」**。

---

## 数据隐私与开发命令

- **本地存储**：所有餐食记录、目标设置、体重趋势、饮水记录均保存在当前设备的本地 IndexedDB 中，不会上传任何个人饮食档案。
- **安全备份**：导出的 JSON 备份文件**永远不包含任何 API Key**，方便安心存网盘或换机恢复；CSV 导出带 UTF-8 BOM，使用 Excel / WPS / Numbers 直接打开中文不乱码。

```bash
npm run dev        # 启动开发服务器
npm run build      # TypeScript 类型检查并构建生产包（输出至 dist/）
npm run preview    # 本地预览生产构建产物
```
