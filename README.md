# 🏞️ 导游证口试练习网站

一个用于备考**福建省导游资格考试「科目五《导游服务能力》」现场考试（口试）**的三关练习工具。

每日三关打卡：**带背 → 挖空 → 背诵**，帮你循序渐进地记住景区讲解词。

## 三关设计

| 关卡 | 内容 | 技术 |
|------|------|------|
| **1️⃣ 带背** | 参考讲解词逐句朗读（机器带读），你跟读 | 浏览器语音合成（免费，无需联网） |
| **2️⃣ 挖空** | 讲解词拆成句子，挖掉关键采分点，你打字填 | 纯前端（免费） |
| **3️⃣ 背诵** | 完整口头背诵，语音识别转文字，核对采分点 | 讯飞语音听写（免费 500次/天） |

## 使用方法

1. **首次使用**：点右上角「⚙️设置」，填入讯飞语音听写的 APPID / APIKey / APISecret（仅第三关需要）
2. 选一个景点，按「1️⃣带背 → 2️⃣挖空 → 3️⃣背诵」顺序练习
3. 手机浏览器也能用（Chrome/Edge 体验最佳）

## 讯飞语音凭证申请（免费）

1. 打开 https://www.xfyun.cn/ 注册登录
2. 控制台 → 创建应用
3. 开通「语音听写（流式版）」
4. 获取 APPID、APIKey、APISecret（灰色小字，注意复制完整）

凭证只保存在你浏览器本地（localStorage），不会上传到任何服务器。

## 本地运行

```bash
cd tour-guide-exam
python -m http.server 8000
# 浏览器打开 http://localhost:8000
```

> 语音识别和麦克风访问需要 HTTPS 或 localhost 环境。直接双击 index.html 打开（file:// 协议）麦克风可能不可用。

## 部署到 GitHub Pages

```bash
git init
git add .
git commit -m "导游证口试练习网站"
git remote add origin https://github.com/<你的用户名>/tour-guide-exam.git
git push -u origin main
```

仓库 → Settings → Pages → 选 main 分支 → 保存，即可通过 `https://<用户名>.github.io/tour-guide-exam/` 访问。

## 目录结构

```
tour-guide-exam/
├── index.html      # 主页面（三关 + 配置弹窗）
├── style.css       # 样式（移动端友好）
├── app.js          # 三关逻辑 + 进度记录
├── asr.js          # 讯飞语音听写（WebSocket + 签名 + 录音）
├── questions.js    # 题库（福建14个景区 + 采分点）
└── README.md
```

## 如何添加/修改题目

编辑 `questions.js`，每个景点对象：

```js
{
  id: 13,
  name: "景点名称",
  prompt: "讲解题目",
  reference: "完整参考讲解词（挖空填空会自动从中挖取采分点关键词）",
  keyPoints: [
    { text: "采分点描述", keywords: ["关键词1", "关键词2"] }
  ]
}
```

## 技术说明

- 纯静态网站，无后端、无框架
- 第一关：浏览器 `speechSynthesis` 语音合成
- 第二关：采分点关键词精确子串匹配挖空
- 第三关：讯飞语音听写 WebSocket（HMAC-SHA256 签名，Web Crypto API），录音用 ScriptProcessorNode 采 PCM 16k
- 进度记录：localStorage

## 已知限制

- 讯飞免费额度 500次/天，单次识别时长上限约 60 秒（长时间背诵会由 VAD 静音自动断句）
- 挖空填空是关键词精确匹配，不识别同义改写
