const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 20
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  recordMode: {
    type: String,
    enum: ['detailed', 'simple', null],
    default: null
  },
  theme: {
    type: String,
    enum: ['default', 'spring'],
    default: 'default'
  },
  isAdmin: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastSync: {
    type: Date,
    default: Date.now
  },
  // 桌面端背景设置
  desktopBackgroundId: {
    type: String,
    default: 'default'
  },
  // 手机端背景设置
  mobileBackgroundId: {
    type: String,
    default: 'default'
  },
  // 兼容旧字段
  backgroundId: {
    type: String,
    default: 'default'
  },
  backgroundType: {
    type: String,
    enum: ['default', 'custom'],
    default: 'default'
  },
  // 音乐播放进度同步
  musicProgress: {
    currentIndex: {
      type: Number,
      default: 0
    },
    currentTime: {
      type: Number,
      default: 0
    },
    isPlaying: {
      type: Boolean,
      default: false
    },
    lastUpdate: {
      type: Date,
      default: Date.now
    }
  }
});

// 密码加密 - 使用12轮salt提升安全性
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// 密码验证
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
