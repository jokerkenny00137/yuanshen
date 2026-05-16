// API 基础配置
const API_BASE_URL = '';

// 获取token
const getToken = () => localStorage.getItem('token');

// 检查是否为访客模式
const isGuestMode = () => sessionStorage.getItem('guestMode') === 'true';

// 设置访客模式
const setGuestMode = (enabled) => {
  if (enabled) {
    sessionStorage.setItem('guestMode', 'true');
    sessionStorage.setItem('guestUser', JSON.stringify({
      id: 'guest_' + Date.now(),
      username: '访客用户',
      isGuest: true
    }));
  } else {
    sessionStorage.removeItem('guestMode');
    sessionStorage.removeItem('guestUser');
    sessionStorage.removeItem('guestWishes');
  }
};

// 获取访客用户数据
const getGuestUser = () => {
  const user = sessionStorage.getItem('guestUser');
  return user ? JSON.parse(user) : null;
};

// 获取访客抽卡记录
const getGuestWishes = () => {
  const wishes = sessionStorage.getItem('guestWishes');
  return wishes ? JSON.parse(wishes) : [];
};

// 保存访客抽卡记录
const saveGuestWish = (data) => {
  const wishes = getGuestWishes();
  const newWish = {
    _id: 'guest_' + Date.now(),
    ...data,
    createdAt: new Date().toISOString()
  };
  wishes.unshift(newWish);
  sessionStorage.setItem('guestWishes', JSON.stringify(wishes));
  return newWish;
};

// 更新访客抽卡记录
const updateGuestWish = (id, data) => {
  const wishes = getGuestWishes();
  const index = wishes.findIndex(w => w._id === id);
  if (index !== -1) {
    wishes[index] = { ...wishes[index], ...data };
    sessionStorage.setItem('guestWishes', JSON.stringify(wishes));
    return wishes[index];
  }
  throw new Error('记录不存在');
};

// 删除访客抽卡记录
const deleteGuestWish = (id) => {
  const wishes = getGuestWishes();
  const filtered = wishes.filter(w => w._id !== id);
  sessionStorage.setItem('guestWishes', JSON.stringify(filtered));
};

// 获取访客统计数据
const getGuestStats = (bannerType = '') => {
  const wishes = getGuestWishes();
  const filtered = bannerType ? wishes.filter(w => w.bannerType === bannerType) : wishes;

  const totalWishes = filtered.length;
  const total5Star = filtered.filter(w => w.rarity === 5).length;
  const total4Star = filtered.filter(w => w.rarity === 4).length;
  const characters = filtered.filter(w => w.itemType === 'character').length;
  const weapons = filtered.filter(w => w.itemType === 'weapon').length;

  const fiveStars = filtered.filter(w => w.rarity === 5);
  const up5Star = fiveStars.filter(w => w.isUp !== false).length;
  const upRate = total5Star > 0 ? ((up5Star / total5Star) * 100).toFixed(1) : 0;

  // 计算保底进度
  let pityProgress = 0;
  const characterWishes = filtered.filter(w => w.bannerType === 'character');
  for (let i = 0; i < characterWishes.length; i++) {
    if (characterWishes[i].rarity === 5) {
      pityProgress = 0;
    } else {
      pityProgress++;
    }
  }

  // 计算平均保底
  let avgPity = 0;
  if (fiveStars.length > 0) {
    const pitySum = fiveStars.reduce((sum, w) => sum + (w.pityCount || 0), 0);
    avgPity = Math.round(pitySum / fiveStars.length);
  }

  return {
    totalWishes,
    total5Star,
    total4Star,
    characters,
    weapons,
    upRate,
    up5Star,
    total5StarCount: total5Star,
    pityProgress,
    avgPity
  };
};

// 获取访客版本统计
const getGuestVersionStats = () => {
  const wishes = getGuestWishes();
  const versionMap = {};

  wishes.forEach(w => {
    if (!versionMap[w.version]) {
      versionMap[w.version] = { count: 0, fiveStar: 0, fourStar: 0 };
    }
    versionMap[w.version].count++;
    if (w.rarity === 5) versionMap[w.version].fiveStar++;
    if (w.rarity === 4) versionMap[w.version].fourStar++;
  });

  const versions = Object.entries(versionMap)
    .map(([version, stats]) => ({ _id: version, ...stats }))
    .sort((a, b) => b._id.localeCompare(a._id));

  return { versions };
};

// 获取访客五星记录
const getGuestFiveStars = () => {
  const wishes = getGuestWishes();
  const fiveStars = wishes.filter(w => w.rarity === 5);
  return { fiveStars };
};

// API请求封装
const apiRequest = async (endpoint, options = {}) => {
  // 访客模式下，抽卡相关API使用本地存储
  if (isGuestMode() && endpoint.startsWith('/api/wishes')) {
    return handleGuestWishRequest(endpoint, options);
  }

  const url = `${API_BASE_URL}${endpoint}`;
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() && { 'Authorization': `Bearer ${getToken()}` }),
      ...options.headers
    },
    ...options
  };

  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }

  try {
    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || '请求失败');
    }

    return data;
  } catch (error) {
    console.error('API请求错误:', error);
    throw error;
  }
};

// 处理访客模式的抽卡请求
const handleGuestWishRequest = (endpoint, options) => {
  const method = options.method || 'GET';

  if (endpoint === '/api/wishes' && method === 'GET') {
    const params = new URLSearchParams(endpoint.split('?')[1] || '');
    let wishes = getGuestWishes();

    // 应用过滤器
    const bannerType = params.get('bannerType');
    const version = params.get('version');
    const rarity = params.get('rarity');

    if (bannerType) wishes = wishes.filter(w => w.bannerType === bannerType);
    if (version) wishes = wishes.filter(w => w.version === version);
    if (rarity) wishes = wishes.filter(w => w.rarity === parseInt(rarity));

    // 分页
    const page = parseInt(params.get('page')) || 1;
    const limit = parseInt(params.get('limit')) || 10;
    const total = wishes.length;
    const pages = Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const paginatedWishes = wishes.slice(start, start + limit);

    return Promise.resolve({
      wishes: paginatedWishes,
      pagination: { page, pages, total, limit }
    });
  }

  if (endpoint === '/api/wishes' && method === 'POST') {
    const newWish = saveGuestWish(options.body);
    return Promise.resolve({ message: '添加成功', wish: newWish });
  }

  if (endpoint.startsWith('/api/wishes/') && method === 'PUT') {
    const id = endpoint.split('/')[3];
    const updated = updateGuestWish(id, options.body);
    return Promise.resolve({ message: '更新成功', wish: updated });
  }

  if (endpoint.startsWith('/api/wishes/') && method === 'DELETE') {
    const id = endpoint.split('/')[3];
    deleteGuestWish(id);
    return Promise.resolve({ message: '删除成功' });
  }

  if (endpoint === '/api/wishes/stats/overview' && method === 'GET') {
    const params = new URLSearchParams(endpoint.split('?')[1] || '');
    const bannerType = params.get('bannerType') || '';
    return Promise.resolve(getGuestStats(bannerType));
  }

  if (endpoint === '/api/wishes/stats/by-version' && method === 'GET') {
    return Promise.resolve(getGuestVersionStats());
  }

  if (endpoint === '/api/wishes/stats/five-star' && method === 'GET') {
    return Promise.resolve(getGuestFiveStars());
  }

  return Promise.resolve({});
};

// 认证相关API
const authAPI = {
  register: (username, email, password) => 
    apiRequest('/api/auth/register', {
      method: 'POST',
      body: { username, email, password }
    }),
  
  login: (username, password) => 
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: { username, password }
    }),
  
  getMe: () => 
    apiRequest('/api/auth/me', {
      method: 'GET'
    }),
  
  updateRecordMode: (recordMode) => 
    apiRequest('/api/auth/record-mode', {
      method: 'PUT',
      body: { recordMode }
    }),
  
  updateTheme: (theme) => 
    apiRequest('/api/auth/theme', {
      method: 'PUT',
      body: { theme }
    })
};

// 抽卡记录相关API
const wishAPI = {
  getAll: (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    return apiRequest(`/api/wishes?${queryString}`, {
      method: 'GET'
    });
  },
  
  getAllByMode: (recordMode, params = {}) => {
    const allParams = { ...params, recordMode };
    const queryString = new URLSearchParams(allParams).toString();
    return apiRequest(`/api/wishes?${queryString}`, {
      method: 'GET'
    });
  },
  
  create: (data) => 
    apiRequest('/api/wishes', {
      method: 'POST',
      body: data
    }),
  
  update: (id, data) => 
    apiRequest(`/api/wishes/${id}`, {
      method: 'PUT',
      body: data
    }),
  
  delete: (id) => 
    apiRequest(`/api/wishes/${id}`, {
      method: 'DELETE'
    }),
  
  getStats: (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    return apiRequest(`/api/wishes/stats/overview?${queryString}`, {
      method: 'GET'
    });
  },
  
  getVersionStats: (recordMode = 'detailed') => {
    const queryString = new URLSearchParams({ recordMode }).toString();
    return apiRequest(`/api/wishes/stats/by-version?${queryString}`, {
      method: 'GET'
    });
  },
  
  getFiveStars: (recordMode = 'detailed') => {
    const queryString = new URLSearchParams({ recordMode }).toString();
    return apiRequest(`/api/wishes/stats/five-star?${queryString}`, {
      method: 'GET'
    });
  }
};

// 本地存储工具
const storage = {
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  get: (key) => {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : null;
  },
  remove: (key) => localStorage.removeItem(key),
  clear: () => localStorage.clear()
};

// 检查登录状态
const checkAuth = () => {
  const token = getToken();
  const userStr = localStorage.getItem('user');
  const user = userStr ? JSON.parse(userStr) : null;

  // 优先检查普通登录状态（token优先于访客模式）
  if (token && user && user.id) {
    // 如果用户已正常登录，清除访客模式
    if (isGuestMode()) {
      setGuestMode(false);
    }
    return { isLoggedIn: true, user, isGuest: false };
  }

  // 检查访客模式
  const guest = getGuestUser();
  if (isGuestMode() && guest) {
    return { isLoggedIn: true, user: guest, isGuest: true };
  }

  return { isLoggedIn: false, user: null, isGuest: false };
};

// 退出登录
const logout = () => {
  // 清除普通登录状态
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  // 清除访客状态
  setGuestMode(false);
  window.location.href = '/login';
};

// 访客登录
const guestLogin = () => {
  setGuestMode(true);
  window.location.href = '/';
};

// 显示提示消息
const showToast = (message, type = 'success') => {
  const existingToast = document.querySelector('.toast');
  if (existingToast) {
    existingToast.remove();
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => toast.classList.add('show'), 10);
  
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
};

// 格式化日期
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// 获取元素图标
const getElementIcon = (element) => {
  const icons = {
    'anemo': '💨',
    'geo': '🪨',
    'electro': '⚡',
    'dendro': '🌿',
    'hydro': '💧',
    'pyro': '🔥',
    'cryo': '❄️'
  };
  return icons[element] || '⭐';
};

// 生成版本选项
const generateVersionOptions = () => {
  const versions = [];
  const currentYear = new Date().getFullYear();
  
  // 生成从1.0到当前版本（预计最多到6.x）
  for (let major = 1; major <= 6; major++) {
    for (let minor = 0; minor <= 8; minor++) {
      const version = `${major}.${minor}`;
      versions.push(version);
    }
  }
  
  return versions.reverse();
};

// 导出
window.API = {
  auth: authAPI,
  wish: wishAPI,
  storage,
  checkAuth,
  logout,
  guestLogin,
  isGuestMode,
  showToast,
  formatDate,
  getElementIcon,
  generateVersionOptions
};
