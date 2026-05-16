const express = require('express');
const router = express.Router();
const { Music, User } = require('../models');
const { upload, handleUploadError } = require('../middleware/upload');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 封面图片存储配置（使用持久化目录）
const coverDir = process.env.NODE_ENV === 'production'
  ? '/app/data/music-covers'
  : path.join(__dirname, '..', 'public', 'music-covers');

const coverStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(coverDir)) {
      fs.mkdirSync(coverDir, { recursive: true });
    }
    cb(null, coverDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `cover-${uniqueSuffix}${ext}`);
  }
});

// 封面文件过滤
const coverFileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('不支持的图片格式。请上传 JPG, PNG 或 WebP 格式的文件。'), false);
  }
};

// 封面上传配置
const coverUpload = multer({
  storage: coverStorage,
  fileFilter: coverFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB 限制
  }
});

// 格式化文件大小
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// 获取播放列表（公开接口）
router.get('/playlist', async (req, res) => {
  try {
    const playlist = await Music.find({ isActive: true })
      .sort({ order: 1, createdAt: 1 })
      .select('-__v');
    
    res.json({
      success: true,
      playlist: playlist.map(song => ({
        id: song._id,
        title: song.title,
        artist: song.artist,
        src: `/music/${song.filename}`,
        cover: song.cover ? `/music-covers/${song.cover}` : null,
        duration: song.duration,
        order: song.order
      }))
    });
  } catch (error) {
    console.error('获取播放列表失败:', error);
    res.status(500).json({ message: '获取播放列表失败' });
  }
});

// 获取所有音乐（管理员接口）
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const musicList = await Music.find()
      .sort({ order: 1, createdAt: 1 })
      .select('-__v');
    
    res.json({
      success: true,
      musicList: musicList.map(song => ({
        id: song._id,
        title: song.title,
        artist: song.artist,
        filename: song.filename,
        originalName: song.originalName,
        cover: song.cover ? `/music-covers/${song.cover}` : null,
        duration: song.duration,
        order: song.order,
        isActive: song.isActive,
        fileSize: formatFileSize(song.fileSize),
        fileSizeBytes: song.fileSize,
        mimeType: song.mimeType,
        createdAt: song.createdAt
      }))
    });
  } catch (error) {
    console.error('获取音乐列表失败:', error);
    res.status(500).json({ message: '获取音乐列表失败' });
  }
});

// 上传音乐（管理员接口）
router.post('/upload', 
  authenticateToken, 
  requireAdmin, 
  upload.single('music'),
  handleUploadError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: '请选择要上传的音乐文件' });
      }

      const { title, artist, order } = req.body;
      
      // 获取当前最大order值
      const maxOrder = await Music.findOne().sort({ order: -1 });
      const newOrder = order !== undefined ? parseInt(order) : (maxOrder ? maxOrder.order + 1 : 0);

      const music = new Music({
        title: title || req.file.originalname.replace(/\.[^/.]+$/, ''),
        artist: artist || '未知艺术家',
        filename: req.file.filename,
        originalName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        order: newOrder
      });

      await music.save();

      res.json({
        success: true,
        message: '音乐上传成功',
        music: {
          id: music._id,
          title: music.title,
          artist: music.artist,
          filename: music.filename,
          order: music.order,
          isActive: music.isActive,
          fileSize: formatFileSize(music.fileSize)
        }
      });
    } catch (error) {
      console.error('上传音乐失败:', error);
      // 删除已上传的文件
      if (req.file) {
        const filePath = path.join(__dirname, '..', 'public', 'music', req.file.filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      res.status(500).json({ message: error.message || '上传音乐失败' });
    }
  }
);

// 更新音乐信息（管理员接口）
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { title, artist, order, isActive } = req.body;
    
    const music = await Music.findById(req.params.id);
    if (!music) {
      return res.status(404).json({ message: '音乐不存在' });
    }

    if (title !== undefined) music.title = title;
    if (artist !== undefined) music.artist = artist;
    if (order !== undefined) music.order = parseInt(order);
    if (isActive !== undefined) music.isActive = isActive;

    await music.save();

    res.json({
      success: true,
      message: '音乐信息更新成功',
      music: {
        id: music._id,
        title: music.title,
        artist: music.artist,
        order: music.order,
        isActive: music.isActive
      }
    });
  } catch (error) {
    console.error('更新音乐信息失败:', error);
    res.status(500).json({ message: '更新音乐信息失败' });
  }
});

// 删除音乐（管理员接口）
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const music = await Music.findById(req.params.id);
    if (!music) {
      return res.status(404).json({ message: '音乐不存在' });
    }

    // 删除物理文件
    const filePath = path.join(__dirname, '..', 'public', 'music', music.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await Music.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: '音乐删除成功'
    });
  } catch (error) {
    console.error('删除音乐失败:', error);
    res.status(500).json({ message: '删除音乐失败' });
  }
});

// 调整顺序（管理员接口）
router.post('/reorder', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { orders } = req.body; // [{ id, order }, ...]
    
    if (!Array.isArray(orders)) {
      return res.status(400).json({ message: '无效的排序数据' });
    }

    // 批量更新顺序
    const updatePromises = orders.map(item => 
      Music.findByIdAndUpdate(item.id, { order: item.order })
    );
    
    await Promise.all(updatePromises);

    res.json({
      success: true,
      message: '排序更新成功'
    });
  } catch (error) {
    console.error('更新排序失败:', error);
    res.status(500).json({ message: '更新排序失败' });
  }
});

// 上传歌曲封面（管理员接口）
router.post('/:id/cover', 
  authenticateToken, 
  requireAdmin, 
  coverUpload.single('cover'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: '请选择要上传的封面图片' });
      }

      const music = await Music.findById(req.params.id);
      if (!music) {
        // 删除已上传的文件
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ success: false, message: '音乐不存在' });
      }

      // 删除旧封面
      if (music.cover) {
        const oldCoverPath = path.join(__dirname, '..', 'public', 'music-covers', music.cover);
        if (fs.existsSync(oldCoverPath)) {
          fs.unlinkSync(oldCoverPath);
        }
      }

      // 更新封面
      music.cover = req.file.filename;
      await music.save();

      res.json({
        success: true,
        message: '封面上传成功',
        cover: `/music-covers/${req.file.filename}`
      });
    } catch (error) {
      // 删除已上传的文件
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }
      console.error('上传封面失败:', error);
      res.status(500).json({ success: false, message: '上传封面失败' });
    }
  }
);

// 删除歌曲封面（管理员接口）
router.delete('/:id/cover', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const music = await Music.findById(req.params.id);
    if (!music) {
      return res.status(404).json({ success: false, message: '音乐不存在' });
    }

    // 删除封面文件
    if (music.cover) {
      const coverPath = path.join(coverDir, music.cover);
      if (fs.existsSync(coverPath)) {
        fs.unlinkSync(coverPath);
      }
      music.cover = null;
      await music.save();
    }

    res.json({
      success: true,
      message: '封面已删除'
    });
  } catch (error) {
    console.error('删除封面失败:', error);
    res.status(500).json({ success: false, message: '删除封面失败' });
  }
});

// 保存音乐播放进度（需要登录）
router.post('/progress', authenticateToken, async (req, res) => {
  try {
    const { currentIndex, currentTime, isPlaying } = req.body;
    const userId = req.user.id;

    await User.findByIdAndUpdate(userId, {
      musicProgress: {
        currentIndex: parseInt(currentIndex) || 0,
        currentTime: parseFloat(currentTime) || 0,
        isPlaying: !!isPlaying,
        lastUpdate: new Date()
      }
    });

    res.json({ success: true, message: '进度已保存' });
  } catch (error) {
    console.error('保存音乐进度失败:', error);
    res.status(500).json({ success: false, message: '保存失败' });
  }
});

// 获取音乐播放进度（需要登录）
router.get('/progress', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).select('musicProgress');

    if (user && user.musicProgress) {
      res.json({
        success: true,
        progress: user.musicProgress
      });
    } else {
      res.json({
        success: true,
        progress: {
          currentIndex: 0,
          currentTime: 0,
          isPlaying: false,
          lastUpdate: new Date()
        }
      });
    }
  } catch (error) {
    console.error('获取音乐进度失败:', error);
    res.status(500).json({ success: false, message: '获取失败' });
  }
});

module.exports = router;
