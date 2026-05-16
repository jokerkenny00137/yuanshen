# 原神抽卡记录管理系统 - 部署指南

## 项目概述
这是一个基于 Node.js + Express + MongoDB 的原神抽卡记录管理系统，支持用户注册登录、抽卡记录管理、数据统计分析和云端同步功能。

## 前置要求
- Node.js >= 18.0.0
- MongoDB 数据库（本地或云端）

## 本地开发

### 1. 安装依赖
```bash
npm install
```

### 2. 配置环境变量
复制 `.env.example` 文件为 `.env`，并填写以下配置：
```
MONGODB_URI=mongodb://localhost:27017/genshin_wish_tracker
JWT_SECRET=your_jwt_secret_key_here
PORT=3000
NODE_ENV=production
```

### 3. 启动服务
```bash
# 开发模式
npm run dev

# 生产模式
npm start
```

访问 http://localhost:3000 即可使用。

## Lighthouse 部署

### 方式一：通过CodeBuddy部署

1. 确保您的代码已提交到Git仓库
2. 在CodeBuddy中点击部署按钮
3. 选择Lighthouse作为部署目标
4. 配置环境变量（见下文）
5. 点击部署

### 方式二：手动部署

1. 登录腾讯云Lighthouse控制台
2. 创建新的应用或进入现有应用
3. 上传项目代码或使用Git部署
4. 在应用设置中配置环境变量
5. 部署应用

### 必需的环境变量

| 变量名 | 说明 | 示例 |
|--------|------|------|
| `MONGODB_URI` | MongoDB连接字符串 | `mongodb://user:pass@host:port/dbname` |
| `JWT_SECRET` | JWT签名密钥 | `your-secret-key-min-32-chars` |
| `PORT` | 应用端口 | `3000` |
| `NODE_ENV` | 环境模式 | `production` |

### 推荐的MongoDB服务

- **MongoDB Atlas**（推荐）：https://www.mongodb.com/atlas
- **腾讯云MongoDB**：https://cloud.tencent.com/product/mongodb

#### 使用MongoDB Atlas的步骤：
1. 注册/登录 MongoDB Atlas
2. 创建免费集群（M0）
3. 在 Database Access 中创建数据库用户
4. 在 Network Access 中添加IP白名单（或允许所有IP）
5. 点击 Connect → Drivers → Node.js，复制连接字符串
6. 将连接字符串填入 `MONGODB_URI` 环境变量，替换 `<password>` 为实际密码

## 项目结构

```
genshin-wish-tracker/
├── middleware/
│   └── auth.js          # JWT认证中间件
├── models/
│   ├── User.js          # 用户模型
│   ├── WishRecord.js    # 抽卡记录模型
│   ├── Version.js       # 版本信息模型
│   └── index.js         # 模型导出
├── public/
│   ├── css/
│   │   └── style.css    # 样式文件
│   ├── js/
│   │   └── api.js       # API封装
│   ├── index.html       # 主页面
│   ├── login.html       # 登录页面
│   └── register.html    # 注册页面
├── routes/
│   ├── auth.js          # 认证路由
│   └── wishes.js        # 抽卡记录路由
├── server.js            # 主服务器文件
├── package.json
├── .env.example
├── .gitignore
├── lighthouse.yml       # Lighthouse部署配置
└── DEPLOY.md            # 部署指南
```

## 功能特性

### 已实现功能
- ✅ 用户注册/登录/退出
- ✅ JWT身份认证
- ✅ 添加/编辑/删除抽卡记录
- ✅ 按卡池类型、版本、稀有度筛选
- ✅ 数据统计分析（总数、五星/四星数、平均保底）
- ✅ 保底进度追踪
- ✅ 版本分布统计
- ✅ 祈愿时间线展示
- ✅ 原神风格UI设计

### API接口

#### 认证接口
- `POST /api/auth/register` - 注册
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `POST /api/auth/forgot-password` - 找回密码验证（验证用户名和邮箱）
- `POST /api/auth/reset-password` - 重设密码

#### 抽卡记录接口
- `GET /api/wishes` - 获取记录列表
- `POST /api/wishes` - 添加记录
- `PUT /api/wishes/:id` - 更新记录
- `DELETE /api/wishes/:id` - 删除记录
- `GET /api/wishes/stats/overview` - 获取统计概览
- `GET /api/wishes/stats/by-version` - 获取版本统计
- `GET /api/wishes/stats/five-star` - 获取五星记录

## 技术栈

- **后端**: Node.js + Express
- **数据库**: MongoDB + Mongoose
- **认证**: JWT + bcryptjs
- **前端**: HTML5 + CSS3 + JavaScript (Vanilla)
- **部署**: 腾讯云Lighthouse

## 注意事项

1. 请务必设置强密码的 `JWT_SECRET`
2. 生产环境建议使用云数据库服务
3. 定期备份数据库数据
4. 如需HTTPS，请配置SSL证书

## 故障排除

### 启动失败
- 检查Node.js版本是否 >= 18
- 检查端口是否被占用
- 检查MongoDB连接是否正常

### 数据库连接失败
- 确认MongoDB URI格式正确
- 检查网络访问权限
- 确认用户名密码正确

## 许可证
MIT License
