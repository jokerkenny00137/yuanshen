const mongoose = require('mongoose');

const wishRecordSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  recordMode: {
    type: String,
    enum: ['detailed', 'simple'],
    required: true,
    default: 'detailed',
    index: true
  },
  itemName: {
    type: String,
    required: true,
    trim: true
  },
  itemType: {
    type: String,
    enum: ['character', 'weapon'],
    required: true
  },
  rarity: {
    type: Number,
    enum: [3, 4, 5],
    required: true
  },
  bannerType: {
    type: String,
    enum: ['character', 'weapon', 'permanent', 'novice'],
    required: true
  },
  version: {
    type: String,
    required: true,
    trim: true
  },
  pityCount: {
    type: Number,
    default: 0
  },
  isGuaranteed: {
    type: Boolean,
    default: false
  },
  isUp: {
    type: Boolean,
    default: true
  },
  wishDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  notes: {
    type: String,
    maxlength: 200,
    trim: true
  }
}, {
  timestamps: true
});

// 索引优化查询
wishRecordSchema.index({ userId: 1, recordMode: 1, version: -1 });
wishRecordSchema.index({ userId: 1, recordMode: 1, bannerType: 1 });
wishRecordSchema.index({ userId: 1, recordMode: 1, wishDate: -1 });

module.exports = mongoose.model('WishRecord', wishRecordSchema);
