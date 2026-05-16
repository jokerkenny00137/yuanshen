const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Background = require('../models/Background');
const User = require('../models/User');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// 使用持久化存储目录
const bgDir = process.env.NODE_ENV === 'production'
  ? '/app/data/backgrounds'
  : path.join(__dirname, '..', 'public', 'backgrounds');

// 确保背景图片目录存在
if (!fs.existsSync(bgDir)) {
  fs.mkdirSync(bgDir, { recursive: true });
}

// 背景图片存储配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, bgDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const type = req.body.type || 'desktop';
    cb(null, `bg-${type}-${uniqueSuffix}${ext}`);
  }
});

// 文件过滤
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('不支持的图片格式。请上传 JPG, PNG, WebP 或 GIF 格式的文件。'), false);
  }
};

// 上传配置
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB 限制
  }
});

// 获取所有背景图片（公开接口 - 只返回启用的）
router.get('/', async (req, res) => {
  try {
    const backgrounds = await Background.find({ isActive: true }).sort({ createdAt: -1 });
    res.json({ success: true, backgrounds });
  } catch (error) {
    console.error('获取背景图片失败:', error);
    res.status(500).json({ success: false, message: '获取背景图片失败' });
  }
});

// 获取所有背景图片（管理员接口 - 包括禁用的）
router.get('/all', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const backgrounds = await Background.find().sort({ createdAt: -1 });
    res.json({ success: true, backgrounds });
  } catch (error) {
    console.error('获取所有背景图片失败:', error);
    res.status(500).json({ success: false, message: '获取背景图片失败' });
  }
});

// 上传背景图片（管理员）
router.post('/upload', authenticateToken, requireAdmin, upload.single('background'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: '请选择要上传的文件' });
    }

    const { name, type } = req.body;
    if (!name || !type) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: '请提供背景名称和类型' });
    }

    const background = new Background({
      name,
      type,
      filename: req.file.filename,
      path: req.file.path,
      url: `/backgrounds/${req.file.filename}`,
      isActive: true
    });

    await background.save();

    res.json({
      success: true,
      message: '背景图片上传成功',
      background
    });
  } catch (error) {
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    console.error('上传背景图片失败:', error);
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: '文件大小超过限制（最大10MB）' });
      }
    }
    res.status(500).json({ success: false, message: '上传背景图片失败' });
  }
});

// 删除背景图片（管理员）
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const background = await Background.findById(req.params.id);
    if (!background) {
      return res.status(404).json({ success: false, message: '背景图片不存在' });
    }

    // 删除文件
    const filePath = path.join(bgDir, path.basename(background.path));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await Background.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: '背景图片删除成功' });
  } catch (error) {
    console.error('删除背景图片失败:', error);
    res.status(500).json({ success: false, message: '删除背景图片失败' });
  }
});

// 切换背景状态（管理员）
router.put('/:id/toggle', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const background = await Background.findById(req.params.id);
    if (!background) {
      return res.status(404).json({ success: false, message: '背景图片不存在' });
    }

    background.isActive = !background.isActive;
    await background.save();

    res.json({ success: true, message: '状态更新成功', background });
  } catch (error) {
    console.error('更新背景状态失败:', error);
    res.status(500).json({ success: false, message: '更新状态失败' });
  }
});

// 获取默认背景ID（返回第一个可用背景）
async function getDefaultBackgroundId(deviceType) {
  try {
    // 查找第一个该类型的可用背景
    const bg = await Background.findOne({
      type: deviceType,
      isActive: true
    }).sort({ createdAt: 1 });
    return bg ? bg._id.toString() : null;
  } catch (error) {
    console.error('获取默认背景失败:', error);
    return null;
  }
}

// 用户获取当前背景设置（支持两端独立）
router.get('/user/current', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('desktopBackgroundId mobileBackgroundId backgroundId backgroundType');
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 兼容旧数据，如果没有新字段则使用旧字段
    let desktopId = user.desktopBackgroundId || user.backgroundId;
    let mobileId = user.mobileBackgroundId || user.backgroundId;
    
    // 如果用户没有设置背景，则使用第一个可用背景作为默认
    if (!desktopId || desktopId === 'default') {
      desktopId = await getDefaultBackgroundId('desktop');
    }
    if (!mobileId || mobileId === 'default') {
      mobileId = await getDefaultBackgroundId('mobile');
    }
    
    let desktopBg = null;
    let mobileBg = null;
    
    if (desktopId && desktopId !== 'default') {
      desktopBg = await Background.findById(desktopId);
    }
    if (mobileId && mobileId !== 'default') {
      mobileBg = await Background.findById(mobileId);
    }

    res.json({
      success: true,
      userBackground: {
        desktopId: desktopId,
        mobileId: mobileId,
        id: user.backgroundId || 'default',
        type: user.backgroundType || 'default'
      },
      backgrounds: {
        desktop: desktopBg,
        mobile: mobileBg
      }
    });
  } catch (error) {
    console.error('获取用户背景设置失败:', error);
    res.status(500).json({ success: false, message: '获取设置失败' });
  }
});

// 用户设置背景（支持指定设备类型）
router.put('/user/select', authenticateToken, async (req, res) => {
  try {
    const { backgroundId, deviceType } = req.body;
    
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 根据设备类型设置对应的背景
    if (deviceType === 'mobile') {
      user.mobileBackgroundId = backgroundId || 'default';
    } else if (deviceType === 'desktop') {
      user.desktopBackgroundId = backgroundId || 'default';
    } else {
      // 兼容旧逻辑，不指定设备类型则设置全局背景
      user.backgroundId = backgroundId || 'default';
      user.desktopBackgroundId = backgroundId || 'default';
      user.mobileBackgroundId = backgroundId || 'default';
    }
    
    user.backgroundType = backgroundId === 'default' ? 'default' : 'custom';
    await user.save();

    let background = null;
    if (backgroundId && backgroundId !== 'default') {
      background = await Background.findById(backgroundId);
    }

    res.json({
      success: true,
      message: '背景设置已保存',
      background: {
        desktopId: user.desktopBackgroundId,
        mobileId: user.mobileBackgroundId,
        id: user.backgroundId,
        type: user.backgroundType,
        data: background
      }
    });
  } catch (error) {
    console.error('保存用户背景设置失败:', error);
    res.status(500).json({ success: false, message: '保存设置失败' });
  }
});

// 获取适合当前设备的背景
router.get('/device/:deviceType', async (req, res) => {
  try {
    const { deviceType } = req.params;
    const backgrounds = await Background.find({ 
      type: deviceType,
      isActive: true 
    }).sort({ createdAt: -1 });
    
    res.json({ success: true, backgrounds });
  } catch (error) {
    console.error('获取设备背景失败:', error);
    res.status(500).json({ success: false, message: '获取背景失败' });
  }
});

module.exports = router;
