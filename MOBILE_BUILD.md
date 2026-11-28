# 食刻 · CalSnap 原生安装包（Android APK & iOS IPA）打包与安装指南

本项目已集成 **Capacitor 8** 原生容器（Android Gradle + iOS Swift Package Manager，**无需 CocoaPods**）以及 **GitHub Actions 云端自动打包流水线**。

即使你的电脑上**没有安装 Xcode、Android Studio 或 JDK**，也能通过 GitHub 免费云端构建直接拿到可安装的 `.apk` 和 `.ipa` 安装包！

---

## 方式一：GitHub Actions 免费云端一键打包（最推荐 · 零本机环境要求）

GitHub 为公开仓库提供**完全免费**的 Linux 与 macOS 构建机（私有仓库每月也自带 2000 分钟免费额度），约 3～6 分钟即可自动产出双端安装包。

### 第 1 步：把项目推送到 GitHub
在项目根目录打开终端执行：

```bash
git add .
git commit -m "feat: add Capacitor Android/iOS native packaging & CI"
git branch -M main
# 将下面的仓库地址替换为你自己的 GitHub 仓库地址
git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
git push -u origin main
```

### 第 2 步：在 GitHub 网页一键触发云端编译
1. 打开你的 GitHub 仓库页面，点击顶部标签栏的 **Actions**。
2. 在左侧工作流列表中点击 **Build Mobile APK & IPA**。
3. 点击右侧的 **Run workflow** 按钮 → 再次点击绿色的 **Run workflow**（或者你每次 `git push` 到 `main` / `master` 分支时它也会自动运行）。
4. 等待两个任务都出现绿色对勾 ✅：
   - **Build Android APK**（Ubuntu 云端构建，约 2 分钟）
   - **Build iOS IPA (Unsigned)**（macOS 15 云端 Xcode + SPM 构建，约 4～6 分钟）

### 第 3 步：下载安装包
点进刚才完成的这次构建记录，滑到底部的 **Artifacts** 区域即可下载：
- `CalSnap-android-apk` → 解压后得到 **`CalSnap-android.apk`**
- `CalSnap-ios-ipa` → 解压后得到 **`CalSnap-ios-unsigned.ipa`**

> **小技巧：自动发布 GitHub Release**
> 如果想生成永久下载地址（Artifacts 默认保留 30 天），只需推送一个 `v` 开头的版本标签即可自动创建 Release 并附上 APK 和 IPA：
> ```bash
> git tag v1.0.0
> git push origin v1.0.0
> ```

> **可选：生成固定签名的 Android Release APK（支持无损覆盖升级与内置自更新）**
> 默认情况下云端会自动打包免密钥、可直接安装的 Debug 版 APK。如果希望后续新版本可以直接覆盖升级（含应用内一键检查更新与静默下载安装，且保留本地饮食记录），可在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加以下 4 个 Secret，流水线会自动以 PKCS12 密钥库切换为正式签名 `assembleRelease`：
> - `ANDROID_KEYSTORE_BASE64`（PKCS12 `.keystore` / `.p12` 文件用 `base64 -i release.keystore | tr -d '\n'` 生成）
> - `ANDROID_KEYSTORE_PASSWORD`
> - `ANDROID_KEY_ALIAS`
> - `ANDROID_KEY_PASSWORD`

> **内置应用内自动更新（Android 一键升级）**
> 从 `v1.4.0` 起，App 已内置 GitHub Releases 自动更新检查（启动静默检测 + 「我的 → 应用更新」手动检测）。安卓端可直接**在应用内显示进度条下载新版 APK 并自动调起系统安装器**覆盖更新（无需手动跳转浏览器，所有本地饮食数据自动保留）；iOS 端受系统限制，点击更新按钮会跳转下载新版 `.ipa` 供 Sideloadly / AltStore 覆盖安装。

---

## 智谱 AI 拍照识图配置（已内置 `glm-4.6v-flash`）

应用已直接内置 **智谱 AI `GLM-4.6V-Flash`（`glm-4.6v-flash`）**（国内直连、免费调用），无需切换模型或填写接口地址：

- **推荐方式（应用内填写，安全通用）**：安装好 App 后，打开 **「我的 → 智谱 AI 拍照识图」**，前往 [智谱开放平台 API Keys 控制台](https://www.bigmodel.cn/usercenter/proj-mgmt/apikeys) 点击 **「添加新的 API Key」** 创建一个**平台通用 API Key**（无需在网站单独选择模型，应用会自动调用免费视觉模型 `glm-4.6v-flash`），复制粘贴到 App 保存即可拍照识图（密钥仅存储在你自己的手机本地）。
- **可选方式（仅限私有仓库：构建期预置默认 Key）**：如果你在自己的 **私有（Private）GitHub 仓库** 中为自用打包，可在仓库 **Settings → Secrets and variables → Actions** 中新增 Secret `VITE_ZHIPU_API_KEY`，云端编译时会自动将其注入前端构建产物，装好即可免填开箱使用。
  > ⚠️ **安全警告**：**切勿**在公开仓库（Public Repo）或公开发布的 GitHub Release 安装包中注入个人 `VITE_ZHIPU_API_KEY`！打包进 APK/IPA 的前端环境变量可被他人从安装包静态提取，导致你的个人 API Key 泄露或被盗刷。公开分发时请务必留空该 Secret，由用户在 App 设置页自行填入免费 Key。

---

## 如何将 APK 安装到安卓手机

1. 将下载好的 **`CalSnap-android.apk`** 通过微信文件传输助手、QQ、AirDrop 替代工具、数据线或网盘传到安卓手机。
2. 在手机文件管理器中点击 `CalSnap-android.apk`。
3. 首次安装第三方 APK 时，系统会弹出安全提示，点击 **「设置」→ 开启「允许来自此来源的应用 / 允许安装未知应用」** 后返回继续安装。
4. 安装完成，回到桌面点击 **「食刻」** 图标，在 **「我的 → 智谱 AI 拍照识图」** 粘贴免费智谱 Key 即可使用原生相机拍照识别热量！
   - 提示：由于已在 Capacitor 中开启原生 `CapacitorHttp`，应用内直连智谱开放平台（`open.bigmodel.cn`）走原生 HTTP 请求，**不会遇到 WebView CORS 跨域拦截**。

---

## 如何将 IPA 免 $99 开发者费安装到 iPhone

iOS 系统要求所有安装包经过 Apple 签名才能安装。如果没有付费的 $99/年 Apple Developer 账号，可以使用**个人免费 Apple ID**配合以下任意一款主流工具，5 分钟完成侧载安装（完全合法、无需越狱）：

### 方案 A：Sideloadly（Windows / Mac 最简单，一次装好）
1. 在电脑下载并安装 [Sideloadly](https://sideloadly.io/)（支持 macOS 和 Windows）。
2. 用数据线将 iPhone 连接到电脑，在手机上点 **「信任此电脑」**。
3. 打开 Sideloadly，把 **`CalSnap-ios-unsigned.ipa`** 拖进左侧 IPA 图标框，输入你的普通 Apple ID（仅发送给苹果官方服务器签发免费个人证书，也可注册一个小号）。
4. 点击 **Start**，首次登录按提示输入密码与双重验证码，等待约 30 秒提示 **Done** 即安装完成。
5. **在 iPhone 上信任开发者证书**：打开手机 **设置 → 通用 → VPN 与设备管理**，点击你的 Apple ID → 点 **「信任」**。
6. （iOS 16+ 如提示需开启开发者模式）：打开 **设置 → 隐私与安全性 → 开发者模式** 并开启后重启一次即可打开「食刻」。

### 方案 B：AltStore / SideStore（推荐 · 支持 Wi-Fi 自动续签）
- **[AltStore](https://altstore.io/)**：在电脑装 AltServer 并给 iPhone 装上 AltStore 后，直接在 iPhone 里把 `CalSnap-ios-unsigned.ipa` 分享到 AltStore 即可签名安装。只要电脑和手机在同一 Wi-Fi 下，AltStore 会在后台自动续签。
- **[SideStore](https://sidestore.io/)**：首次借助电脑安装一次后，之后**完全脱离电脑**，直接在手机里通过内置 VPN 一键刷新续签！

### 方案 C：爱思助手（国内 Windows / Mac 用户熟悉）
1. 用数据线连接 iPhone 并打开爱思助手。
2. 进入 **工具箱 → IPA 签名** → 添加 `CalSnap-ios-unsigned.ipa` → 选择 **使用 Apple ID 签名** → 输入个人 Apple ID 完成签名。
3. 签名完成后点击 **打开已签名 IPA 位置** 并安装到手机，再按上述步骤在 iPhone「VPN 与设备管理」中信任即可。

> **关于免费个人 Apple ID 的 7 天有效期与自动续签机制**
> - 苹果规定使用免费个人 Apple ID 签名的应用证书有效期为 **7 天**，到期后图标会暂时无法打开（**你的所有饮食记录数据都安全保存在本地，续签后不会丢失**）。
> - **Sideloadly** 已内置 **Wi-Fi 自动续签**（勾选高级选项中的自动刷新，电脑开机同 Wi-Fi 时自动续期）；**AltStore / SideStore** 也支持后台或一键续签。
> - 如果你已拥有 $99/年 Apple Developer 付费账号，用 Xcode 或付费证书签名即可获得 **1 年**有效期，或直接提交 TestFlight 长期使用。

---

## 方式二：本机 Mac 打包与真机调试指南

如果你的 Mac 已安装 **Android Studio** 或 **Xcode**，也可以直接在本机编译、调试并安装到手机：

### 通用前端构建与同步命令
每次修改了 `src/` 里的网页代码后，执行一次同步即可将最新构建产物更新到 `android/` 和 `ios/`：

```bash
npm run cap:sync      # 构建 dist/ 并同步到 Android & iOS
```

### Android 本机打包（需 Android Studio + JDK 21）
```bash
# 方式 1：打开 Android Studio 图形界面（点击顶部 Run 运行到真机，或 Build → Build APK）
npm run cap:android

# 方式 2：纯命令行直接生成 APK
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
# 产物位置：android/app/build/outputs/apk/debug/app-debug.apk
```

### iOS 本机打包（需 Xcode 16+，已内置 Swift Package Manager，无需安装 CocoaPods）
```bash
# 1. 构建网页并打开 Xcode 工程（ios/App/App.xcodeproj）
npm run cap:ios
```
2. 在 Xcode 中等待 10～30 秒自动拉取 Swift Package 依赖（`CapApp-SPM`）。
3. 选中左侧 **App** 项目 → **Signing & Capabilities** → 在 **Team** 下拉框登录你的个人 Apple ID（如 Bundle ID 冲突可改为 `com.你的名字.calsnap`）。
4. 用数据线连接 iPhone，在顶部设备列表选择你的真机，点击左上角 **▶ Run** 即可直接编译安装到手机！

---

## 图标重新生成说明

原生应用图标与启动页已预生成并保存在 `android/` 和 `ios/` 目录中。如果你将来修改了品牌配色，只需编辑并重新运行零依赖脚本即可一键刷新全部尺寸（含苹果要求的无 Alpha 通道 `1024×1024` RGB 图标与 Android 自适应前景图标）：

```bash
python3 scripts/generate-mobile-icons.py
```
