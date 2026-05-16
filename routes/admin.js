const express = require('express');
const router = express.Router();
const User = require('../models/User');
const WishRecord = require('../models/WishRecord');
const { authMiddleware } = require('../middleware/auth');
const bcrypt = require('bcryptjs');

// 检查是否为管理员
const adminMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    
    // 检查用户是否有管理员权限
    if (!user.isAdmin) {
      return res.status(403).json({ message: '没有管理员权限' });
    }
    
    next();
  } catch (error) {
    res.status(500).json({ message: '服务器错误' });
  }
};

// 获取所有用户列表
router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    
        // 获取每个用户的抽卡记录数量
        const userStats = await Promise.all(users.map(async (user) => {
          const wishCount = await WishRecord.countDocuments({ userId: user._id });
          return {
            id: user._id,
            username: user.username,
            email: user.email,
            createdAt: user.createdAt,
            lastSync: user.lastSync,
            wishCount
          };
        }));
    
    res.json({ users: userStats });
  } catch (error) {
    console.error('获取用户列表错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 重置用户密码
router.post('/users/:userId/reset-password', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: '密码长度至少为6个字符' });
    }

    const user = await User.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }

    // 直接设置密码，让 pre('save') 钩子自动加密
    user.password = newPassword;
    await user.save();

    res.json({ message: '密码重置成功' });
  } catch (error) {
    console.error('重置密码错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 删除用户账户
router.delete('/users/:userId', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    
    // 不能删除自己
    if (user._id.toString() === req.userId) {
      return res.status(400).json({ message: '不能删除自己的账户' });
    }
    
    // 删除用户的抽卡记录
    await WishRecord.deleteMany({ userId: user._id });
    
    // 删除用户
    await User.findByIdAndDelete(req.params.userId);
    
    res.json({ message: '用户删除成功' });
  } catch (error) {
    console.error('删除用户错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取系统统计
router.get('/stats', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalWishes = await WishRecord.countDocuments();
    
    // 获取五星数量
    const fiveStarCount = await WishRecord.countDocuments({ 
      itemType: { $in: ['character', 'weapon'] },
      $or: [
        { rarity: 5 },
        { itemName: { $regex: /^五星|5星/, $options: 'i' } }
      ]
    });
    
    // 获取今日新增用户
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayUsers = await User.countDocuments({ createdAt: { $gte: today } });
    
    // 获取今日抽卡记录
    const todayWishes = await WishRecord.countDocuments({ createdAt: { $gte: today } });
    
    res.json({
      totalUsers,
      totalWishes,
      fiveStarCount,
      todayUsers,
      todayWishes
    });
  } catch (error) {
    console.error('获取统计错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

module.exports = router;
