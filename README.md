# 原神抽卡记录管理系统

> 一个专为原神玩家设计的抽卡记录管理工具，帮助您高效追踪和管理游戏中的祈愿历史。

![原神抽卡记录](https://img.shields.io/badge/Genshin-Wish%20Tracker-gold)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![MongoDB](https://img.shields.io/badge/MongoDB-5.0+-blue)

## ✨ 功能特性

- 🔐 **用户认证** - 安全的注册登录系统，支持JWT身份验证
- 📝 **记录管理** - 添加、编辑、删除抽卡记录
- 📊 **数据统计** - 总抽数、五星/四星数量、平均保底等统计分析
- 🎯 **保底追踪** - 实时显示保底进度，提醒小保底和大保底状态
- 📅 **版本分布** - 按游戏版本查看抽卡数据分布
- ⏰ **时间线** - 可视化展示祈愿历史时间线
- 🎨 **原神风格UI** - 深色主题，金色点缀，沉浸式游戏体验
- ☁️ **云端同步** - 数据云端存储，多端同步

## 🚀 快速开始

### 环境要求
- Node.js >= 18.0.0
- MongoDB 数据库

### 安装步骤

1. **克隆项目**
```bash
git clone <your-repo-url>
cd genshin-wish-tracker
```

2. **安装依赖**
```bash
npm install
```

3. **配置环境变量**
```bash
cp .env.example .env
# 编辑 .env 文件，填写您的配置
```

4. **启动服务**
```bash
# 开发模式
npm run dev

# 生产模式
npm start
```

5. **访问应用**
浏览器打开 http://localhost:3000

## 📸 界面预览

### 登录页
- 原神风格粒子动画背景
- 简洁的登录表单

### 概览页
- 统计数据卡片展示
- 保底进度条可视化
- 最近五星记录

### 记录页
- 完整的抽卡记录列表
- 支持筛选和分页
- 快捷添加/编辑/删除

### 统计页
- 多维度数据分析
- 版本分布统计
- 卡池类型切换

## 📁 项目结构

```
genshin-wish-tracker/
├── middleware/          # 中间件
├── models/             # 数据模型
├── public/             # 静态资源
│   ├── css/
│   ├── js/
│   └── *.html
├── routes/             # API路由
├── server.js           # 主入口
└── package.json
```

## 🔧 配置说明

### 环境变量

| 变量名 | 必填 | 说明 |
|--------|------|------|
| `MONGODB_URI` | 是 | MongoDB连接字符串 |
| `JWT_SECRET` | 是 | JWT签名密钥 |
| `PORT` | 否 | 服务端口，默认3000 |
| `NODE_ENV` | 否 | 环境模式 |

### 推荐的MongoDB服务
- [MongoDB Atlas](https://www.mongodb.com/atlas)（免费512MB）
- [腾讯云MongoDB](https://cloud.tencent.com/product/mongodb)

## 🌐 部署

### Lighthouse部署
1. 配置 `lighthouse.yml` 文件
2. 设置环境变量
3. 点击部署

详细步骤请参考 [DEPLOY.md](./DEPLOY.md)

## 📝 API文档

### 认证接口
- `POST /api/auth/register` - 用户注册
- `POST /api/auth/login` - 用户登录
- `GET /api/auth/me` - 获取当前用户

### 抽卡记录接口
- `GET /api/wishes` - 获取记录列表（支持分页筛选）
- `POST /api/wishes` - 添加记录
- `PUT /api/wishes/:id` - 更新记录
- `DELETE /api/wishes/:id` - 删除记录
- `GET /api/wishes/stats/overview` - 统计概览
- `GET /api/wishes/stats/by-version` - 版本统计
- `GET /api/wishes/stats/five-star` - 五星记录

## 🎨 设计特色

- **配色方案**: 深蓝底色 + 金色点缀，呼应原神UI风格
- **粒子效果**: 浮动光点动画背景
- **毛玻璃效果**: 卡片使用backdrop-filter实现
- **响应式设计**: 适配桌面和移动设备

## 🤝 贡献

欢迎提交Issue和Pull Request！

## 📄 许可证

MIT License

---

> 💫 祝您抽卡欧气满满，十连双黄！
