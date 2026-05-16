const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const mongoose = require('mongoose');
const WishRecord = require('../models/WishRecord');
const { authMiddleware } = require('../middleware/auth');

// 添加抽卡记录
router.post('/', authMiddleware, [
  body('itemName').trim().notEmpty().withMessage('请输入物品名称'),
  body('itemType').isIn(['character', 'weapon']).withMessage('物品类型无效'),
  body('rarity').isInt({ min: 3, max: 5 }).withMessage('稀有度无效'),
  body('bannerType').isIn(['character', 'weapon', 'permanent', 'novice']).withMessage('卡池类型无效'),
  body('version').trim().notEmpty().withMessage('请输入版本号'),
  body('wishDate').isISO8601().withMessage('日期格式无效'),
  body('isUp').optional().isBoolean().withMessage('isUp必须是布尔值'),
  body('recordMode').optional().isIn(['detailed', 'simple']).withMessage('记录模式无效')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    // 转换数据类型
    const wishData = {
      ...req.body,
      rarity: parseInt(req.body.rarity),
      pityCount: req.body.pityCount ? parseInt(req.body.pityCount) : 0,
      userId: req.userId,
      recordMode: req.body.recordMode || 'detailed'
    };

    const wish = new WishRecord(wishData);
    await wish.save();

    res.status(201).json({ message: '记录添加成功', wish });
  } catch (error) {
    console.error('添加抽卡记录错误:', error);
    res.status(500).json({ message: '服务器错误: ' + error.message });
  }
});

// 批量添加抽卡记录
router.post('/batch', authMiddleware, async (req, res) => {
  try {
    const { wishes } = req.body;
    if (!Array.isArray(wishes) || wishes.length === 0) {
      return res.status(400).json({ message: '请提供有效的抽卡记录数组' });
    }

    const wishesWithUser = wishes.map(wish => ({
      ...wish,
      userId: req.userId
    }));

    const result = await WishRecord.insertMany(wishesWithUser);
    res.status(201).json({ 
      message: `成功添加 ${result.length} 条记录`,
      count: result.length 
    });
  } catch (error) {
    console.error('批量添加错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取统计信息 - 必须放在 /:id 之前
router.get('/stats/overview', authMiddleware, async (req, res) => {
  try {
    const { bannerType, mode = 'detailed' } = req.query;
    const query = { 
      userId: new mongoose.Types.ObjectId(req.userId),
      recordMode: mode
    };
    if (bannerType) query.bannerType = bannerType;

    const stats = await WishRecord.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalWishes: { $sum: 1 },
          total5Star: { 
            $sum: { $cond: [{ $eq: ['$rarity', 5] }, 1, 0] }
          },
          total4Star: { 
            $sum: { $cond: [{ $eq: ['$rarity', 4] }, 1, 0] }
          },
          total3Star: { 
            $sum: { $cond: [{ $eq: ['$rarity', 3] }, 1, 0] }
          },
          up5Star: {
            $sum: { $cond: [{ $and: [{ $eq: ['$rarity', 5] }, { $eq: ['$isUp', true] }] }, 1, 0] }
          },
          permanent5Star: {
            $sum: { $cond: [{ $and: [{ $eq: ['$rarity', 5] }, { $eq: ['$isUp', false] }] }, 1, 0] }
          },
          characters: {
            $sum: { $cond: [{ $eq: ['$itemType', 'character'] }, 1, 0] }
          },
          weapons: {
            $sum: { $cond: [{ $eq: ['$itemType', 'weapon'] }, 1, 0] }
          },
          // 简洁模式：计算所有五星记录的pityCount总和
          totalPityCount: {
            $sum: { $cond: [{ $eq: ['$rarity', 5] }, { $ifNull: ['$pityCount', 0] }, 0] }
          }
        }
      }
    ]);

    // 计算保底进度（仅详细模式使用）
    const last5Star = await WishRecord.findOne({ 
      userId: new mongoose.Types.ObjectId(req.userId), 
      recordMode: mode,
      rarity: 5,
      ...(bannerType && { bannerType })
    }).sort({ wishDate: -1 });

    let pityProgress = 0;
    if (last5Star) {
      const wishesSinceLast5Star = await WishRecord.countDocuments({
        userId: new mongoose.Types.ObjectId(req.userId),
        recordMode: mode,
        wishDate: { $gt: last5Star.wishDate },
        ...(bannerType && { bannerType })
      });
      pityProgress = wishesSinceLast5Star;
    } else {
      pityProgress = await WishRecord.countDocuments({
        userId: new mongoose.Types.ObjectId(req.userId),
        recordMode: mode,
        ...(bannerType && { bannerType })
      });
    }

    const result = stats[0] || {
      totalWishes: 0,
      total5Star: 0,
      total4Star: 0,
      total3Star: 0,
      up5Star: 0,
      permanent5Star: 0,
      characters: 0,
      weapons: 0,
      totalPityCount: 0
    };

    // 简洁模式：总抽数 = 所有五星记录的pityCount总和
    // 详细模式：总抽数 = 记录总数
    let finalTotalWishes = result.totalWishes;
    if (mode === 'simple') {
      finalTotalWishes = result.totalPityCount || 0;
    }

    // 计算平均保底数
    let avgPity = 0;
    if (result.total5Star > 0) {
      // 自动计算：总抽数 / 五星数量
      avgPity = (finalTotalWishes / result.total5Star).toFixed(1);
    }

    // 计算UP率
    let upRate = 0;
    if (result.total5Star > 0) {
      upRate = ((result.up5Star || 0) / result.total5Star * 100).toFixed(1);
    }

    res.json({
      ...result,
      totalWishes: finalTotalWishes,
      pityProgress,
      avgPity: parseFloat(avgPity),
      upRate: parseFloat(upRate),
      softPity: pityProgress >= 74,
      hardPity: pityProgress >= 90
    });
  } catch (error) {
    console.error('获取统计错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取版本分布统计 - 必须放在 /:id 之前
router.get('/stats/by-version', authMiddleware, async (req, res) => {
  try {
    const { recordMode = 'detailed' } = req.query;
    const stats = await WishRecord.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(req.userId), recordMode } },
      {
        $group: {
          _id: '$version',
          count: { $sum: 1 },
          fiveStar: {
            $sum: { $cond: [{ $eq: ['$rarity', 5] }, 1, 0] }
          },
          fourStar: {
            $sum: { $cond: [{ $eq: ['$rarity', 4] }, 1, 0] }
          }
        }
      },
      { $sort: { _id: -1 } }
    ]);

    res.json({ versions: stats });
  } catch (error) {
    console.error('获取版本统计错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取五星记录 - 必须放在 /:id 之前
router.get('/stats/five-star', authMiddleware, async (req, res) => {
  try {
    const { recordMode = 'detailed' } = req.query;
    const fiveStars = await WishRecord.find({
      userId: new mongoose.Types.ObjectId(req.userId),
      recordMode,
      rarity: 5
    }).sort({ wishDate: -1 });

    res.json({ fiveStars });
  } catch (error) {
    console.error('获取五星记录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取抽卡记录列表
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { bannerType, version, rarity, page = 1, limit = 50, recordMode = 'detailed' } = req.query;
    
    const query = { userId: req.userId, recordMode };
    if (bannerType) query.bannerType = bannerType;
    if (version) query.version = version;
    if (rarity) query.rarity = parseInt(rarity);

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [wishes, total] = await Promise.all([
      WishRecord.find(query)
        .sort({ wishDate: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      WishRecord.countDocuments(query)
    ]);

    res.json({
      wishes,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('获取抽卡记录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取单个抽卡记录 - 必须放在所有具体路由之后
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const wish = await WishRecord.findOne({ _id: req.params.id, userId: req.userId });
    if (!wish) {
      return res.status(404).json({ message: '记录不存在' });
    }
    res.json({ wish });
  } catch (error) {
    console.error('获取记录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 更新抽卡记录
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    // 获取现有记录
    const existingWish = await WishRecord.findOne({ _id: req.params.id, userId: req.userId });
    if (!existingWish) {
      return res.status(404).json({ message: '记录不存在' });
    }
    
    // 构建更新数据，保留原有的recordMode
    const updateData = { ...req.body };
    if (!updateData.recordMode) {
      updateData.recordMode = existingWish.recordMode;
    }
    
    const wish = await WishRecord.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updateData,
      { new: true, runValidators: true }
    );
    
    res.json({ message: '记录更新成功', wish });
  } catch (error) {
    console.error('更新记录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 删除抽卡记录
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const wish = await WishRecord.findOneAndDelete({ 
      _id: req.params.id, 
      userId: req.userId 
    });
    
    if (!wish) {
      return res.status(404).json({ message: '记录不存在' });
    }
    
    res.json({ message: '记录删除成功' });
  } catch (error) {
    console.error('删除记录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

module.exports = router;
