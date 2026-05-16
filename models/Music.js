const mongoose = require('mongoose');

const musicSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  artist: {
    type: String,
    default: '未知艺术家',
    trim: true
  },
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  cover: {
    type: String,
    default: null
  },
  duration: {
    type: Number,
    default: 0
  },
  order: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  fileSize: {
    type: Number,
    default: 0
  },
  mimeType: {
    type: String,
    default: 'audio/mpeg'
  }
}, {
  timestamps: true
});

// 索引
musicSchema.index({ order: 1 });
musicSchema.index({ isActive: 1 });

module.exports = mongoose.model('Music', musicSchema);
