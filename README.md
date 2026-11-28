# 食刻 · CalSnap

> 拍照即识热量 · 专为中餐与国人饮食习惯打造的免费开源 AI 热量记录应用（内置智谱 `GLM-4.6V-Flash` 免费视觉模型 / 零订阅费 / 数据 100% 存本地）

**食刻 · CalSnap** 是一款受 Cal AI 极简体验启发、深度适配中餐饮食场景的移动端优先食物热量记录应用。支持直接作为手机 App（Android APK / iOS IPA）安装，也支持浏览器与 PWA“添加到主屏幕”使用——**无需注册账号、无月费会员、不上传你的饮食记录到第三方服务器**。

---

## 核心特性

- **内置智谱 `GLM-4.6V-Flash` 拍照识图**：无需折腾复杂的模型选择或代理配置，国内网络直连免费调用（支持 `glm-4.6v-flash` → `glm-4.1v-thinking-flash` → `glm-4v-flash` 自动兜底回退）；拍一张中餐合照即可自动拆分为多道独立菜品并估算克重、热量、蛋白质、碳水、脂肪与膳食纤维。
- **中餐特色「用油量」一键调节**：每道菜支持在 **少油清淡 / 正常家常 / 重油外卖** 之间实时切换，解决中餐隐形烹调油估算难题。
- **AI 修正结果（Fix Result）**：识别有偏差？直接说一句“米饭只吃了一半”或“去掉那碗汤，加一杯无糖美式”，智谱 AI 立即重新核算。
- **四种丝滑记餐方式**：拍照识别、相册选图、自然语言文字记餐（未填 Key 时也可使用内置 144 种中餐词库离线解析）、内置 **144 种常见中餐食库**秒搜与自定义食物。
- **本地优先隐私存储**：全部餐食、体重、饮水与缩略图均存储在设备本地 IndexedDB 中，支持一键 **JSON 备份/还原** 与 **Excel 兼容 CSV 导出**。
- **全平台体验**：支持 Android / iOS 原生安装包（见 [MOBILE_BUILD.md](./MOBILE_BUILD.md)）与 iPhone Safari / Android Chrome PWA 添加到主屏幕，浅色/深色主题自适应。

---

## 1 分钟开启免费拍照识图（内置智谱 GLM-4.6V-Flash）

应用已直接内置 **智谱 `GLM-4.6V-Flash` 免费视觉模型**（接口固定为 `https://open.bigmodel.cn/api/paas/v4`），无需选择厂商或在网页上单独挑选模型，只需填入智谱平台的通用 API Key 即可开拍：

1. 访问 [智谱开放平台 · API Keys 控制台](https://www.bigmodel.cn/usercenter/proj-mgmt/apikeys) 并登录账号。
2. 点击 **「添加新的 API Key」**，复制生成的平台通用密钥。
3. 打开「食刻」→ **「我的 → 智谱 AI 识图」**，粘贴 API Key，点击 **「测试连接」** 确认畅通后点 **「保存配置」** 即可。

> **免 Key 离线可用功能**：即便暂未填写 API Key，**「搜食物」**（144 种内置中餐食库 + 自定义食物）、**「一句话记」**（本地中文食库解析）、饮水、体重与趋势图表均可离线正常使用。
>
> **可选私有构建注入**：如果你在个人本地或私有仓库编译，也可以通过环境变量 `VITE_ZHIPU_API_KEY` 预置默认 Key（**切勿将个人 API Key 提交到公开 GitHub 仓库或公开发布包**）。

---

## 本地运行与手机局域网预览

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

> **提示**：由于浏览器安全策略限制，网页版在非 `localhost` 环境下调用手机摄像头与安装 PWA 需要 **HTTPS**；也可以直接打包原生手机 App，详见 [MOBILE_BUILD.md](./MOBILE_BUILD.md)。

---

## 1 分钟免费部署网页版 / PWA（HTTPS）

### 方式 A：Vercel 一键部署
1. 将本项目代码推送到你自己的 GitHub 仓库。
2. 打开 [Vercel](https://vercel.com/) 并使用 GitHub 登录，点击 **Add New Project** 导入该仓库。
3. 框架预设会自动识别为 **Vite**，直接点击 **Deploy**，约 30 秒即可获得 `https://xxx.vercel.app` 专属 HTTPS 地址。

### 方式 B：Cloudflare Pages 免费部署
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 关联 GitHub 仓库。
2. 构建命令填写 `npm run build`，输出目录填写 `dist`。
3. 点击部署即可获得免费全球 CDN 加速的 HTTPS 域名。

---

## 手机安装方式

### 方式 1：安装为原生 App（Android `.apk` / iOS `.ipa`）
本项目已集成 Capacitor 8 原生工程与 GitHub Actions 自动云端打包流程，详细步骤请参阅 [MOBILE_BUILD.md](./MOBILE_BUILD.md)。

### 方式 2：网页版添加到主屏幕（PWA）
- **iPhone / iPad（使用 Safari）**：打开你的 HTTPS 部署链接 → 点击底部 **分享按钮** → 选择 **「添加到主屏幕」** → 点击 **「添加」**。
- **Android（Chrome / Edge）**：打开你的 HTTPS 部署链接 → 点击浏览器菜单 `⋮` → 选择 **「安装应用」 / 「添加到主屏幕」**。

---

## 数据隐私与备份说明

- **本地存储**：所有餐食记录、目标设置、体重趋势、饮水记录与 API Key 均仅保存在当前设备的本地 IndexedDB 中。
- **安全备份**：导出的 JSON 备份文件**不会包含你的 API Key**，方便安心存网盘或换机导入。
- **表格导出**：支持导出带 UTF-8 BOM 的 CSV 文件，使用 Excel / WPS / Numbers 直接双击即可正常显示中文，不乱码。

---

## 开发与构建命令

```bash
npm run dev        # 启动开发服务器
npm run build      # 类型检查并构建生产包（输出至 dist/）
npm run preview    # 本地预览生产构建产物
```
