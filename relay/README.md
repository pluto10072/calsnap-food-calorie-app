# 国内免梯子用户反馈中转云函数部署指南（3 分钟完成）

为了让国内用户**无需开梯子、无需登录 GitHub 账号**即可直接在 App 内提交反馈并秒级写入 `docs/feedback/v{version}.md`（同时支持零缓存实时查看公开反馈与国内检查更新），推荐使用下面任意一种免费国产云函数部署中转接口。

> **安全说明**：GitHub 写入凭据（`GITHUB_FEEDBACK_TOKEN`）只保存在云函数环境变量中，**绝不写入 APK / 前端代码 / Git 仓库**。

---

## 第一步：创建最小权限 GitHub Token（30 秒）

1. 打开 [GitHub Fine-grained Personal Access Tokens 页面](https://github.com/settings/personal-access-tokens/new)
2. **Token name** 填 `calsnap-feedback-relay`，**Expiration** 选 1 年（或自定义）
3. **Repository access** 选择 **Only select repositories** → 只勾选 `pluto10072/calsnap-food-calorie-app`
4. **Permissions → Repository permissions** 只开一项：**`Contents` → `Read and write`**（其他全部保持 `No access`）
5. 点击 **Generate token**，复制生成的 `github_pat_...` 备用。

---

## 第二步：任选一种国产云函数部署（2 分钟）

### 方案 A（最稳推荐）：阿里云函数计算 FC 3.0 · 中国香港节点
> 国内网络可直接访问云函数公网 URL，同时香港出海 100% 稳定秒连 GitHub API；新用户可免费领取 3 个月算力包，个人轻量反馈后续按量仅几分钱/月。

1. 打开 [阿里云函数计算 FC 控制台](https://fcnext.console.aliyun.com/)，左上角地域切换为 **中国香港（cn-hongkong）**
2. 点击 **创建函数 → 事件函数**，运行环境选 **Node.js 20**，函数名填 `calsnap-feedback`
3. 触发器选择 **添加触发器 → HTTP 触发器**，认证方式选 **无需认证**，请求方法勾选 **GET / POST / OPTIONS**
4. 将本目录 [`cloud-feedback.js`](./cloud-feedback.js) 全文粘贴覆盖 `index.js`，点击 **部署代码**
5. 进入 **配置 → 环境变量**，添加：
   - `GITHUB_FEEDBACK_TOKEN` = 第一步复制的 `github_pat_...`
6. 在 **触发器** 页复制公网访问地址（形如 `https://calsnap-feedback-xxxx.cn-hongkong.fcapp.run`）。

### 方案 B（同等稳定）：腾讯云云函数 SCF · 中国香港节点
1. 打开 [腾讯云 SCF 控制台](https://console.cloud.tencent.com/scf/list)，地域选 **中国香港（ap-hongkong）**
2. 新建 **事件函数**，运行环境选 **Nodejs 18.15**（或 20），将 [`cloud-feedback.js`](./cloud-feedback.js) 粘贴到 `index.js`（入口保持默认 `index.main_handler`）
3. 在 **函数配置 → 环境变量** 中添加 `GITHUB_FEEDBACK_TOKEN`
4. 开启 **函数 URL**（免鉴权），复制生成的 `https://...` 地址。

### 方案 C（最快免配触发器）：Laf (`laf.run`) 网页 IDE
1. 登录 [laf.run](https://laf.run)，新建一个免费应用
2. 在左侧 **环境变量** 添加 `GITHUB_FEEDBACK_TOKEN`
3. 在左侧 **云函数** 新建函数名为 `feedback`（勾选 `GET` / `POST` / `OPTIONS`），粘贴 [`laf-feedback.ts`](./laf-feedback.ts) 并点击 **发布**
4. 复制右侧生成的 `https://<AppID>.laf.run/feedback`。

---

## 第三步：接入食刻 CalSnap 构建

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加 Secret：
- Name: `VITE_FEEDBACK_ENDPOINT`
- Value: 第二步复制的 `https://...` 地址

此后打出的 APK / IPA 将自动启用 **国内免梯子 · 应用内免登录实时直传反馈**！
