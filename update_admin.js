const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://mongodb:27017/yuanshen';

async function updateAdmin() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB连接成功');
    
    const User = require('./models/User');
    
    const result = await User.updateOne(
      { username: 'jokerkenny' },
      { $set: { isAdmin: true } }
    );
    
    console.log('更新结果:', result);
    
    if (result.modifiedCount > 0) {
      console.log('✅ jokerkenny 已成功设置为管理员！');
    } else {
      console.log('⚠️ 未找到用户或未做更改');
    }
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('更新失败:', error);
  }
}

updateAdmin();
