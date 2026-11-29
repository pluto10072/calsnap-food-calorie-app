<div align="center">

<h1>
  <img src="./docs/logo.svg" alt="食刻 CalSnap 图标" width="48" height="48" align="absmiddle" />
  &nbsp;食刻 · CalSnap
</h1>

**拍照即识热量 · 专为中餐与国人饮食习惯打造的免费开源 AI 热量记录 App**

*Snap-to-track AI calorie & macro tracker tailored for Chinese cuisine — zero subscriptions, local-first privacy, out-of-the-box AI vision.*

<p>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/tag/v1.4.2"><img src="https://img.shields.io/badge/Release-v1.4.2-10B981?style=flat-square" alt="Release v1.4.2" /></a>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.4.2/CalSnap-android.apk"><img src="https://img.shields.io/badge/Android-APK%20直装-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android APK" /></a>
  <a href="https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.4.2/CalSnap-ios-unsigned.ipa"><img src="https://img.shields.io/badge/iOS-IPA%20侧载-18181B?style=flat-square&logo=apple&logoColor=white" alt="iOS IPA" /></a>
  <a href="https://docs.qq.com/smartsheet/form/ZosNFBVwakEE%2Ft00i2h%2FvKkfv6"><img src="https://img.shields.io/badge/在线反馈-腾讯文档免梯子-3B82F6?style=flat-square" alt="在线提交反馈" /></a>
  <a href="https://docs.qq.com/smartsheet/DWm9zTkZCVndha0VF"><img src="https://img.shields.io/badge/公开反馈-按版本分组查看-0EA5E9?style=flat-square" alt="查看公开反馈" /></a>
  <img src="https://img.shields.io/badge/PWA-支持添加到主屏幕-5A0FC8?style=flat-square" alt="PWA" />
  <img src="https://img.shields.io/badge/定价-零订阅费%20Free-F59E0B?style=flat-square" alt="零订阅费" />
</p>

</div>

---

## 立即下载安装（Releases）

> **开箱即用**：官方预编译 Release 安装包已内置智谱视觉大模型服务，**下载安装后无需注册账号、无需填写 API Key**，打开即可直接拍照识别热量！

| 平台 | 下载链接（v1.4.2） | 安装说明 |
| :--- | :--- | :--- |
| **Android（安卓）** | **[下载 `CalSnap-android.apk`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.4.2/CalSnap-android.apk)** | 下载后直接点击安装（允许“安装未知来源应用”即可） |
| **iOS（iPhone / iPad）** | **[下载 `CalSnap-ios-unsigned.ipa`](https://github.com/pluto10072/calsnap-food-calorie-app/releases/download/v1.4.2/CalSnap-ios-unsigned.ipa)** | 支持 **Sideloadly / AltStore / SideStore / 爱思助手** 免 $99 开发者费侧载安装，详见 [MOBILE_BUILD.md](./MOBILE_BUILD.md) |
| **用户反馈（国内免梯子）** | **[在线提交反馈（腾讯文档，国内免梯子）](https://docs.qq.com/smartsheet/form/ZosNFBVwakEE%2Ft00i2h%2FvKkfv6)** · **[查看公开反馈（按版本分组）](https://docs.qq.com/smartsheet/DWm9zTkZCVndha0VF)** | App 内「我的 → 用户反馈」亦可直连提交与实时查看 |
| **全部历史版本** | **[查看最新 Release](https://github.com/pluto10072/calsnap-food-calorie-app/releases/latest)** · **[GitHub Releases 总览](https://github.com/pluto10072/calsnap-food-calorie-app/releases)** · **[GitHub 反馈存档](./docs/feedback/README.md)** | 查看版本更新包或历史版本反馈存档 |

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
      <img src="./docs/screenshots/04-foods.png" width="240" alt="320+ 权威本地食库与 15 大分类" /><br />
      <sub><b>320+ 权威本地食库与 15 大分类</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/05-settings.png" width="240" alt="开箱即用 AI 与应用内更新" /><br />
      <sub><b>开箱即用 AI 与应用内更新</b></sub>
    </td>
    <td align="center">
      <img src="./docs/screenshots/06-home-dark.png" width="240" alt="首页仪表盘（深色 OLED）" /><br />
      <sub><b>首页仪表盘（深色 OLED）</b></sub>
    </td>
  </tr>
</table>

---

## 核心特性

- **开箱即用 · 三模型智能容灾 + 权威食库软校准识图**：内置智谱免费视觉模型（`GLM-4V-Flash` → `GLM-4.6V-Flash` → `GLM-4.1V-Thinking-Flash` 确定性解码与自动容灾切换），结合 320+ 权威食库软校准与 Atwater 宏量守恒校验，拍一张合照即可精准拆分多道独立菜品并估算克重与营养。
- **分品类「用油量」与份量微调 + 逐菜换食材**：覆盖 **15 大食物分类（14 大内置 + 自定义）** 与 **5 大餐次（早餐/午餐/晚餐/加餐/夜宵）**，火锅烧烤/炒菜/汤面/西餐日韩按品类差异化核算烹调油（奶茶、水果、烘焙甜品、零食、酱料智能免调油）；每道菜支持一键 **「换食材」** 或按新名称重算热量与蛋白。
- **AI 一句话修正（Fix Result）**：识别有偏差？直接说一句“米饭只吃了一半”或“把烤肉换成水浸金枪鱼泥”，AI 自动重新核算整餐营养。
- **四种丝滑记餐方式**：拍照识图、相册选图、自然语言文字记餐（无网时也可通过本地词库解析）、内置 **320+ 权威本地食库**（含中式早餐、火锅烧烤、西餐日韩、连锁茶饮、烘焙甜品、酱料油脂等 14 大内置分类）秒搜收藏与自定义食物。
- **趋势复盘与科学目标**：内置 Mifflin-St Jeor BMR/TDEE 计算器、7/30 天热量柱状图、三大营养素占比圆环、饮水快捷打卡与体重 BMI 曲线。
- **应用内检查更新与 Android 一键直装**：内置 GitHub Releases 版本检测与更新提示，Android 端支持应用内带进度条直接下载并自动调起系统安装，数据完整保留。
- **100% 本地优先隐私存储**：全部饮食、体重、饮水与缩略图均仅保存在设备本地 IndexedDB 中，支持一键 **JSON 完整备份/恢复** 与 **Excel 兼容 UTF-8 BOM CSV 导出**。
- **全平台原生与 PWA 体验**：提供 Capacitor 8 原生 Android APK / iOS IPA 安装包，也支持网页版添加到主屏幕，浅色与深色 OLED 主题自适应。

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
  > **安全提示**：切勿将个人 API Key 提交到公开 GitHub 仓库。即便暂不配置 Key，内置 **320+ 权威本地食库**、**离线文字记餐**、饮水与体重记录仍可完整使用。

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
