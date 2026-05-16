const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

// 生成JWT - 使用32位以上密钥
const JWT_SECRET = process.env.JWT_SECRET || 'genshin_wish_tracker_secret_key_2024_fall_back_key';

// 登录失败限制配置
const LOGIN_ATTEMPTS = new Map(); // IP -> { count, lockUntil }
const MAX_ATTEMPTS = 5;           // 最大尝试次数
const LOCK_TIME = 15 * 60 * 1000; // 锁定时间15分钟

// 清理过期的登录尝试记录（每10分钟）
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of LOGIN_ATTEMPTS.entries()) {
    if (data.lockUntil && data.lockUntil < now) {
      LOGIN_ATTEMPTS.delete(ip);
    }
  }
}, 10 * 60 * 1000);

// 检查登录限制中间件
const checkLoginLimit = (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress;
  const attempt = LOGIN_ATTEMPTS.get(ip);
  
  if (attempt && attempt.lockUntil && attempt.lockUntil > Date.now()) {
    const remainingTime = Math.ceil((attempt.lockUntil - Date.now()) / 60000);
    return res.status(429).json({
      message: `登录失败次数过多，请${remainingTime}分钟后重试`
    });
  }
  
  next();
};

const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
};

// 注册
router.post('/register', [
  body('username').trim().isLength({ min: 3, max: 20 }).withMessage('用户名长度必须在3-20个字符之间'),
  body('email').isEmail().normalizeEmail().withMessage('请输入有效的邮箱地址'),
  body('password').isLength({ min: 6 }).withMessage('密码长度至少为6个字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { username, email, password } = req.body;

    // 检查用户名是否已存在
    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      return res.status(400).json({ 
        message: existingUser.username === username ? '用户名已存在' : '邮箱已被注册' 
      });
    }

    // 创建新用户
    const user = new User({ username, email, password });
    await user.save();

    const token = generateToken(user._id);
    res.status(201).json({
      message: '注册成功',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        recordMode: user.recordMode,
        theme: user.theme,
        isAdmin: user.isAdmin
      }
    });
  } catch (error) {
    console.error('注册错误:', error);
    res.status(500).json({ message: '服务器错误，请稍后重试' });
  }
});

// 登录 - 带防暴力破解保护
router.post('/login', checkLoginLimit, [
  body('username').trim().notEmpty().withMessage('请输入用户名'),
  body('password').notEmpty().withMessage('请输入密码')
], async (req, res) => {
  const ip = req.ip || req.connection.remoteAddress;
  
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { username, password } = req.body;

    // 查找用户（支持用户名或邮箱登录）
    const user = await User.findOne({
      $or: [{ username }, { email: username }]
    });

    if (!user) {
      // 记录失败尝试
      recordFailedAttempt(ip);
      return res.status(401).json({ message: '用户名或密码错误' });
    }

    // 验证密码
    const isValidPassword = await user.comparePassword(password);
    if (!isValidPassword) {
      // 记录失败尝试
      recordFailedAttempt(ip);
      const attemptsLeft = getAttemptsLeft(ip);
      const msg = attemptsLeft > 0 
        ? `用户名或密码错误，还剩${attemptsLeft}次机会`
        : '用户名或密码错误';
      return res.status(401).json({ message: msg });
    }

    // 登录成功，清除失败记录
    LOGIN_ATTEMPTS.delete(ip);

    // 更新最后同步时间
    user.lastSync = new Date();
    await user.save();

    const token = generateToken(user._id);
    res.json({
      message: '登录成功',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        lastSync: user.lastSync,
        recordMode: user.recordMode,
        theme: user.theme,
        isAdmin: user.isAdmin
      }
    });
  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({ message: '服务器错误，请稍后重试' });
  }
});

// 记录失败尝试
function recordFailedAttempt(ip) {
  const now = Date.now();
  let attempt = LOGIN_ATTEMPTS.get(ip);
  
  if (!attempt) {
    attempt = { count: 0, lockUntil: null };
  }
  
  // 如果已经过了锁定时间，重置计数
  if (attempt.lockUntil && attempt.lockUntil < now) {
    attempt = { count: 0, lockUntil: null };
  }
  
  attempt.count++;
  
  // 达到最大尝试次数，设置锁定
  if (attempt.count >= MAX_ATTEMPTS) {
    attempt.lockUntil = now + LOCK_TIME;
  }
  
  LOGIN_ATTEMPTS.set(ip, attempt);
}

// 获取剩余尝试次数
function getAttemptsLeft(ip) {
  const attempt = LOGIN_ATTEMPTS.get(ip);
  if (!attempt) return MAX_ATTEMPTS;
  return Math.max(0, MAX_ATTEMPTS - attempt.count);
}

// 获取当前用户信息
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    res.json({ user });
  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 更新记录模式
router.put('/record-mode', authMiddleware, async (req, res) => {
  try {
    const { recordMode } = req.body;
    
    if (!recordMode || !['detailed', 'simple'].includes(recordMode)) {
      return res.status(400).json({ message: '无效的记录模式' });
    }
    
    const user = await User.findByIdAndUpdate(
      req.userId,
      { recordMode },
      { new: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    
    res.json({ 
      message: '记录模式更新成功',
      user
    });
  } catch (error) {
    console.error('更新记录模式错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 更新主题
router.put('/theme', authMiddleware, async (req, res) => {
  try {
    const { theme } = req.body;
    
    if (!theme || !['default', 'spring'].includes(theme)) {
      return res.status(400).json({ message: '无效的主题' });
    }
    
    const user = await User.findByIdAndUpdate(
      req.userId,
      { theme },
      { new: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    
    res.json({ 
      message: '主题更新成功',
      user
    });
  } catch (error) {
    console.error('更新主题错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 找回密码 - 验证用户名和邮箱
router.post('/forgot-password', [
  body('username').trim().notEmpty().withMessage('请输入用户名'),
  body('email').isEmail().normalizeEmail().withMessage('请输入有效的邮箱地址')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { username, email } = req.body;

    // 查找匹配的用户
    const user = await User.findOne({ username, email });
    if (!user) {
      return res.status(404).json({ message: '用户名与邮箱不匹配' });
    }

    res.json({
      message: '验证成功，请设置新密码',
      userId: user._id
    });
  } catch (error) {
    console.error('找回密码验证错误:', error);
    res.status(500).json({ message: '服务器错误，请稍后重试' });
  }
});

// 重设密码
router.post('/reset-password', [
  body('userId').notEmpty().withMessage('用户ID不能为空'),
  body('newPassword').isLength({ min: 6 }).withMessage('密码长度至少为6个字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { userId, newPassword } = req.body;

    // 查找用户
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }

    // 更新密码（会通过pre save钩子自动加密）
    user.password = newPassword;
    await user.save();

    res.json({ message: '密码重设成功，请使用新密码登录' });
  } catch (error) {
    console.error('重设密码错误:', error);
    res.status(500).json({ message: '服务器错误，请稍后重试' });
  }
});

module.exports = router;
