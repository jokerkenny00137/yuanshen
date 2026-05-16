const mongoose = require('mongoose');

const versionSchema = new mongoose.Schema({
  versionNumber: {
    type: String,
    required: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  featuredCharacters: [{
    name: String,
    element: String,
    rarity: Number
  }],
  featuredWeapons: [{
    name: String,
    type: String,
    rarity: Number
  }]
});

module.exports = mongoose.model('Version', versionSchema);
