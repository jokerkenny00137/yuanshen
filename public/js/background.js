// 全局背景管理器 - 支持电脑端和手机端独立设置
class BackgroundManager {
  constructor() {
    this.currentBackground = 'default';
    this.backgrounds = [];
    this.resizeTimeout = null;
    this.lastResize = 0;
    this.deviceType = this.getDeviceType();
    this.init();
  }

  // 获取设备类型
  getDeviceType() {
    return window.matchMedia('(max-width: 768px)').matches ? 'mobile' : 'desktop';
  }

  async init() {
    // 创建背景层
    this.createBackgroundLayers();
    
    // 加载用户背景设置
    await this.loadUserBackground();
    
    // 监听窗口大小变化，使用防抖优化性能
    window.addEventListener('resize', () => {
      this.debouncedResize();
    }, { passive: true });
  }
  
  // 防抖处理resize事件
  debouncedResize() {
    const now = Date.now();
    if (now - this.lastResize < 250) {
      clearTimeout(this.resizeTimeout);
    }
    this.lastResize = now;
    this.resizeTimeout = setTimeout(() => {
      this.handleResize();
    }, 250);
  }

  createBackgroundLayers() {
    // 检查是否已存在
    if (document.querySelector('.dynamic-background')) return;

    // 动态背景层
    const bgLayer = document.createElement('div');
    bgLayer.className = 'dynamic-background';
    bgLayer.id = 'dynamicBackground';
    document.body.insertBefore(bgLayer, document.body.firstChild);

    // 暗化遮罩层
    const overlay = document.createElement('div');
    overlay.className = 'background-overlay';
    overlay.id = 'backgroundOverlay';
    document.body.insertBefore(overlay, bgLayer.nextSibling);
  }

  async loadUserBackground() {
    try {
      // 获取所有可用背景
      const response = await fetch('/api/backgrounds');
      const data = await response.json();
      
      if (data.success) {
        this.backgrounds = data.backgrounds || [];
      }

      // 获取用户设置
      const token = localStorage.getItem('token');
      if (token) {
        const userResponse = await fetch('/api/backgrounds/user/current', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        const userData = await userResponse.json();
        
        if (userData.success) {
          // 根据设备类型获取对应的背景ID
          let bgId = this.deviceType === 'mobile' 
            ? userData.userBackground?.mobileId
            : userData.userBackground?.desktopId;
          
          // 如果后端返回了具体的背景数据，优先使用
          const bgData = this.deviceType === 'mobile'
            ? userData.backgrounds?.mobile
            : userData.backgrounds?.desktop;
          
          if (bgData && bgData._id) {
            bgId = bgData._id;
          }
          
          // 如果有有效背景ID则应用
          if (bgId && bgId !== 'default') {
            this.currentBackground = bgId;
            this.applyBackground(bgId);
          }
        }
      }
    } catch (error) {
      console.error('加载背景设置失败:', error);
    }
  }

  applyBackground(bgId) {
    const bgLayer = document.getElementById('dynamicBackground');
    if (!bgLayer) return;

    // 如果没有背景ID，清空背景
    if (!bgId || bgId === 'default') {
      bgLayer.style.backgroundImage = '';
      bgLayer.style.backgroundColor = 'transparent';
      bgLayer.style.opacity = '1';
      bgLayer.style.display = 'block';
      this.currentBackground = null;
      return;
    }

    // 获取当前设备类型
    const deviceType = this.getDeviceType();

    // 查找对应设备的背景
    let bg = this.backgrounds.find(b => b._id === bgId && b.type === deviceType && b.isActive);
    
    // 如果没找到对应设备的背景，尝试找另一个设备的
    if (!bg) {
      bg = this.backgrounds.find(b => b._id === bgId && b.isActive);
    }

    if (bg) {
      // 预加载图片避免闪烁
      const img = new Image();
      img.onload = () => {
        bgLayer.style.opacity = '0';
        setTimeout(() => {
          bgLayer.style.backgroundImage = `url(${bg.url})`;
          bgLayer.style.opacity = '1';
        }, 50);
      };
      img.onerror = () => {
        console.warn('背景图片加载失败:', bg.url);
        bgLayer.style.backgroundImage = '';
      };
      img.src = bg.url;
      this.currentBackground = bgId;
    } else {
      // 如果找不到背景，使用默认
      bgLayer.style.backgroundImage = '';
      this.currentBackground = 'default';
    }
  }

  previewBackground(bgId) {
    const bgLayer = document.getElementById('dynamicBackground');
    if (!bgLayer) return;

    // 如果没有背景ID，清空背景
    if (!bgId || bgId === 'default') {
      bgLayer.style.backgroundImage = '';
      return;
    }

    // 获取当前设备类型
    const deviceType = this.getDeviceType();

    // 查找对应设备的背景
    let bg = this.backgrounds.find(b => b._id === bgId && b.type === deviceType && b.isActive);
    
    // 如果没找到对应设备的背景，尝试找另一个设备的
    if (!bg) {
      bg = this.backgrounds.find(b => b._id === bgId && b.isActive);
    }

    if (bg) {
      bgLayer.style.backgroundImage = `url(${bg.url})`;
    } else {
      bgLayer.style.backgroundImage = '';
    }
  }

  handleResize() {
    // 检测设备类型是否变化
    const newDeviceType = this.getDeviceType();
    if (newDeviceType !== this.deviceType) {
      this.deviceType = newDeviceType;
      // 重新加载对应设备的背景
      this.loadUserBackground();
    }
  }

  // 获取当前背景ID
  getCurrentBackground() {
    return this.currentBackground;
  }

  // 获取设备类型
  getCurrentDeviceType() {
    return this.deviceType;
  }

  // 刷新背景列表
  async refreshBackgrounds() {
    await this.loadUserBackground();
  }
}

// 初始化背景管理器
document.addEventListener('DOMContentLoaded', () => {
  window.backgroundManager = new BackgroundManager();
});
