/**
 * 音乐播放器组件
 * 液态玻璃效果折叠式播放器，带旋转光碟封面
 */
class MusicPlayer {
  constructor(options = {}) {
    this.container = null;
    this.audio = null;
    this.playlist = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.isDragging = false;
    this.isExpanded = false;
    this.volume = parseFloat(localStorage.getItem('musicVolume')) || 0.5;
    // 默认自动播放
    this.autoplay = localStorage.getItem('musicAutoplay') !== 'false';
    this.showPlayer = options.showPlayer !== false;
    // 播放模式: 'sequence'顺序, 'random'随机, 'loop'单曲循环, 'listLoop'列表循环
    this.playMode = localStorage.getItem('musicPlayMode') || 'sequence';
    this.playedIndices = []; // 记录已播放的歌曲索引(用于随机模式)
    this.targetCurrentTime = 0; // 目标播放进度，用于恢复上次播放位置
    
    this.init();
  }

  async init() {
    await this.loadPlaylist();
    if (this.showPlayer) {
      this.createPlayerUI();
    }
    this.createAudioElement();
    this.loadSavedState();
    
    // 尝试从服务器获取进度（云端同步）
    await this.loadProgressFromServer();
  }

  // 从服务器加载播放进度（跨设备同步）
  async loadProgressFromServer() {
    try {
      const token = localStorage.getItem('token');
      if (!token || this.playlist.length === 0) {
        this.loadProgressFromLocal();
        return;
      }

      const response = await fetch('/api/music/progress', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const data = await response.json();
      if (data.success && data.progress) {
        const { currentIndex, currentTime } = data.progress;
        
        if (currentIndex >= 0 && currentIndex < this.playlist.length) {
          this.currentIndex = currentIndex;
          const song = this.playlist[currentIndex];
          this.updateSongInfo(song);
          this.updatePlayButton();
          
          this.targetCurrentTime = currentTime || 0;
          this.audio.src = song.src;
          
          if (this.autoplay) {
            setTimeout(() => {
              if (this.audio.readyState >= 1) {
                if (this.targetCurrentTime > 0 && this.targetCurrentTime < this.audio.duration) {
                  this.audio.currentTime = this.targetCurrentTime;
                }
                this.audio.play().then(() => {
                  this.isPlaying = true;
                  this.updatePlayButton();
                  this.startDiscAnimation();
                }).catch((error) => {
                  if (error.name === 'NotAllowedError') {
                    this.isPlaying = false;
                    this.updatePlayButton();
                  }
                });
              } else {
                this.play(currentIndex, this.targetCurrentTime);
              }
            }, 500);
          }
        }
      } else {
        this.loadProgressFromLocal();
      }
    } catch (error) {
      this.loadProgressFromLocal();
    }
  }

  // 从本地存储加载进度（后备方案）
  loadProgressFromLocal() {
    const savedIndex = localStorage.getItem('currentMusicIndex');
    const savedTime = parseFloat(localStorage.getItem('musicCurrentTime')) || 0;
    
    if (savedIndex !== null && this.playlist.length > 0) {
      const index = parseInt(savedIndex);
      if (index >= 0 && index < this.playlist.length) {
        this.currentIndex = index;
        const song = this.playlist[index];
        this.updateSongInfo(song);
        this.updatePlayButton();
        
        this.targetCurrentTime = savedTime;
        this.audio.src = song.src;
        
        if (this.autoplay) {
          setTimeout(() => {
            if (this.audio.readyState >= 1) {
              if (savedTime > 0 && savedTime < this.audio.duration) {
                this.audio.currentTime = savedTime;
              }
              this.audio.play().then(() => {
                this.isPlaying = true;
                this.updatePlayButton();
                this.startDiscAnimation();
              }).catch((error) => {
                if (error.name === 'NotAllowedError') {
                  this.isPlaying = false;
                  this.updatePlayButton();
                }
              });
            } else {
              this.play(index, savedTime);
            }
          }, 500);
        }
      }
    }
  }

  // 加载播放列表
  async loadPlaylist() {
    try {
      const response = await fetch('/api/music/playlist');
      const data = await response.json();
      if (data.success) {
        this.playlist = data.playlist || [];
      }
    } catch (error) {
      console.error('加载播放列表失败:', error);
      this.playlist = [];
    }
  }

  // 创建播放器UI
  createPlayerUI() {
    // 检查是否已存在
    if (document.getElementById('music-player')) {
      return;
    }

    const playerHTML = `
      <div id="music-player" class="music-player-collapsed">
        <div class="music-player-glass">
          <!-- 迷你模式 - 槽形设计 -->
          <div class="music-player-mini">
            <div class="music-mini-info" id="music-mini-toggle">
              <div class="music-disc-container">
                <div class="music-disc" id="music-disc">
                  <div class="disc-inner">
                    <div class="disc-label"></div>
                  </div>
                </div>
              </div>
              <div class="music-mini-text">
                <div class="music-mini-title" id="music-title">未播放</div>
                <div class="music-mini-artist" id="music-artist">点击展开</div>
              </div>
              <div class="music-mini-wave" id="music-mini-wave">
                <span></span><span></span><span></span>
              </div>
            </div>
            <div class="music-mini-controls">
              <button class="music-mini-play" id="music-play" title="播放/暂停">
                <svg id="play-icon-mini" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                <svg id="pause-icon-mini" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
              </button>
            </div>
          </div>
          
          <!-- 展开模式 -->
          <div class="music-player-expanded" id="music-expanded">
            <div class="music-expanded-header">
              <div class="music-expanded-title">🎵 音乐播放器</div>
              <button class="music-expanded-close" id="music-close" title="收起">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
            
            <div class="music-expanded-info">
              <div class="music-expanded-cover-container">
                <div class="music-expanded-disc" id="music-expanded-disc">
                  <div class="disc-inner">
                    <div class="disc-label"></div>
                  </div>
                </div>
              </div>
              <div class="music-expanded-details">
                <div class="music-expanded-song" id="music-title-expanded">未播放</div>
                <div class="music-expanded-artist" id="music-artist-expanded">-</div>
              </div>
            </div>
            
            <div class="music-progress-container">
              <span class="music-time" id="music-current">0:00</span>
              <div class="music-progress-bar" id="music-progress-bar">
                <div class="music-progress" id="music-progress"></div>
                <div class="music-progress-handle" id="music-progress-handle"></div>
              </div>
              <span class="music-time" id="music-duration">0:00</span>
            </div>
            
            <div class="music-controls-expanded">
              <button class="music-btn music-mode-btn" id="music-mode" title="切换播放模式">
                <svg id="mode-sequence" viewBox="0 0 24 24" fill="currentColor" style="display:${this.playMode === 'sequence' ? 'block' : 'none'}"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>
                <svg id="mode-random" viewBox="0 0 24 24" fill="currentColor" style="display:${this.playMode === 'random' ? 'block' : 'none'}"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>
                <svg id="mode-loop" viewBox="0 0 24 24" fill="currentColor" style="display:${this.playMode === 'loop' ? 'block' : 'none'}"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>
                <svg id="mode-listLoop" viewBox="0 0 24 24" fill="currentColor" style="display:${this.playMode === 'listLoop' ? 'block' : 'none'}"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>
              </button>
              <button class="music-btn" id="music-prev" title="上一首">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>
              </button>
              <button class="music-btn music-play-btn-expanded" id="music-play-expanded" title="播放/暂停">
                <svg id="play-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                <svg id="pause-icon" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
              </button>
              <button class="music-btn" id="music-next" title="下一首">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>
              </button>
            </div>
            
            <div class="music-volume-container-expanded">
              <button class="music-btn music-volume-btn" id="music-mute" title="静音">
                <svg id="volume-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
                <svg id="mute-icon" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73 4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>
              </button>
              <div class="music-volume-bar" id="music-volume-bar">
                <div class="music-volume" id="music-volume"></div>
              </div>
            </div>
            
            <!-- 播放器设置 -->
            <div class="music-settings">
              <label class="music-autoplay-toggle">
                <input type="checkbox" id="music-autoplay-checkbox" ${this.autoplay ? 'checked' : ''}>
                <span class="toggle-slider"></span>
                <span class="toggle-label">自动播放</span>
              </label>
            </div>
            
            <div class="music-list-toggle" id="music-list-toggle">
              <span>查看播放列表 (${this.playlist.length}首)</span>
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z"/></svg>
            </div>
            
            <div class="music-playlist" id="music-playlist" style="display:none">
              <div class="music-playlist-items" id="music-playlist-items"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // 插入到body末尾
    const div = document.createElement('div');
    div.innerHTML = playerHTML;
    document.body.appendChild(div.firstElementChild);

    this.container = document.getElementById('music-player');
    this.bindEvents();
    this.updateVolumeUI();
    this.renderPlaylist();
  }

  // 创建音频元素
  createAudioElement() {
    this.audio = new Audio();
    this.audio.volume = this.volume;
    // 手机端需要设置预加载策略，使用auto确保获取完整元数据
    this.audio.preload = 'auto';

    // 使用多个事件确保能获取到时长（手机端兼容性）
    const updateDurationAndSeek = () => {
      const duration = this.audio.duration;
      // 确保时长是有效数字且大于0
      if (duration && isFinite(duration) && duration > 0) {
        this.updateDuration();
        // 音频加载完成后，恢复目标播放进度
        if (this.targetCurrentTime > 0 && this.targetCurrentTime < duration) {
          this.audio.currentTime = this.targetCurrentTime;
          this.targetCurrentTime = 0;
        }
      }
    };

    // 监听所有可能获取到时长的事件
    this.audio.addEventListener('loadedmetadata', updateDurationAndSeek);
    this.audio.addEventListener('canplay', updateDurationAndSeek);
    this.audio.addEventListener('durationchange', updateDurationAndSeek);
    this.audio.addEventListener('canplaythrough', updateDurationAndSeek);
    
    // 对于某些手机浏览器，需要监听progress事件
    this.audio.addEventListener('progress', () => {
      if (this.audio.duration && isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.updateDuration();
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      if (!this.isDragging) {
        this.updateProgress();
        // 保存当前播放进度到本地
        localStorage.setItem('musicCurrentTime', this.audio.currentTime);
        localStorage.setItem('currentMusicIndex', this.currentIndex);
      }
    });

    this.audio.addEventListener('ended', () => {
      this.handleSongEnd();
    });

    this.audio.addEventListener('error', (e) => {
      console.error('音频加载失败:', e);
      // 尝试重新加载当前歌曲
      if (this.audio.src) {
        console.log('尝试重新加载音频...');
        setTimeout(() => {
          this.audio.load();
        }, 1000);
      }
    });

    // 页面关闭前保存进度
    window.addEventListener('beforeunload', () => {
      this.saveProgress();
    });

    // 页面可见性变化时保存/恢复进度（切换标签页/最小化/后台）
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // 页面隐藏时保存进度
        this.saveProgress();
      } else {
        // 页面重新可见时，恢复播放状态（手机端可能被回收）
        this.restorePlaybackState();
      }
    });

    // 定期保存进度（每3秒），防止手机端意外关闭或切换应用
    this.saveProgressInterval = setInterval(() => {
      this.saveProgress();
    }, 3000);
  }

  // 保存播放进度（本地 + 云端同步）
  async saveProgress() {
    if (!this.audio) return;
    
    const currentTime = this.audio.currentTime || 0;
    const currentIndex = this.currentIndex || 0;
    
    // 保存到本地存储
    localStorage.setItem('musicCurrentTime', currentTime);
    localStorage.setItem('currentMusicIndex', currentIndex);
    
    // 同步到服务器（实现跨设备同步）
    try {
      const token = localStorage.getItem('token');
      if (token) {
        await fetch('/api/music/progress', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            currentIndex: currentIndex,
            currentTime: currentTime,
            isPlaying: this.isPlaying
          })
        });
      }
    } catch (error) {
      // 云端同步失败不影响本地使用
      console.log('云端同步失败，已保存到本地');
    }
  }

  // 处理歌曲结束
  handleSongEnd() {
    // 当前歌曲播放完成，重置进度
    localStorage.setItem('musicCurrentTime', 0);
    
    switch (this.playMode) {
      case 'loop':
        // 单曲循环
        this.audio.currentTime = 0;
        this.play(this.currentIndex);
        break;
      case 'random':
        // 随机播放
        this.playRandom();
        break;
      case 'listLoop':
      case 'sequence':
      default:
        // 列表循环或顺序播放
        if (this.currentIndex < this.playlist.length - 1) {
          this.next();
        } else {
          if (this.playMode === 'listLoop') {
            this.play(0);
          } else {
            // 顺序播放到最后停止
            this.isPlaying = false;
            this.updatePlayButton();
          }
        }
        break;
    }
  }

  // 随机播放
  playRandom() {
    if (this.playlist.length <= 1) {
      this.play(0);
      return;
    }
    
    // 记录已播放的歌曲
    this.playedIndices.push(this.currentIndex);
    
    // 如果所有歌曲都播放过了，重置记录
    if (this.playedIndices.length >= this.playlist.length) {
      this.playedIndices = [this.currentIndex];
    }
    
    // 随机选择一首未播放的歌曲
    let availableIndices = [];
    for (let i = 0; i < this.playlist.length; i++) {
      if (!this.playedIndices.includes(i)) {
        availableIndices.push(i);
      }
    }
    
    const randomIndex = availableIndices[Math.floor(Math.random() * availableIndices.length)];
    this.play(randomIndex);
  }

  // 切换播放模式
  togglePlayMode() {
    const modes = ['sequence', 'random', 'loop', 'listLoop'];
    const currentIndex = modes.indexOf(this.playMode);
    this.playMode = modes[(currentIndex + 1) % modes.length];
    
    localStorage.setItem('musicPlayMode', this.playMode);
    this.updatePlayModeUI();
    
    const modeNames = {
      'sequence': '顺序播放',
      'random': '随机播放',
      'loop': '单曲循环',
      'listLoop': '列表循环'
    };
    
    this.showToast(modeNames[this.playMode]);
  }

  // 更新播放模式UI
  updatePlayModeUI() {
    const modes = ['sequence', 'random', 'loop', 'listLoop'];
    modes.forEach(mode => {
      const el = document.getElementById(`mode-${mode}`);
      if (el) {
        el.style.display = this.playMode === mode ? 'block' : 'none';
      }
    });
  }

  // 显示提示
  showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'music-toast';
    toast.textContent = message;
    this.container.appendChild(toast);
    
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 1500);
  }

  // 绑定事件
  bindEvents() {
    if (!this.container) return;

    // 展开/收起
    document.getElementById('music-mini-toggle').addEventListener('click', () => {
      this.toggleExpand();
    });

    document.getElementById('music-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleExpand();
    });

    // 播放列表切换
    document.getElementById('music-list-toggle').addEventListener('click', () => {
      this.togglePlaylist();
    });

    // 迷你模式播放/暂停
    document.getElementById('music-play').addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePlay();
    });

    // 展开模式播放/暂停
    document.getElementById('music-play-expanded').addEventListener('click', () => {
      this.togglePlay();
    });

    // 上一首
    document.getElementById('music-prev').addEventListener('click', () => {
      this.prev();
    });

    // 下一首
    document.getElementById('music-next').addEventListener('click', () => {
      this.next();
    });

    // 播放模式切换
    document.getElementById('music-mode').addEventListener('click', () => {
      this.togglePlayMode();
    });

    // 自动播放开关
    const autoplayCheckbox = document.getElementById('music-autoplay-checkbox');
    if (autoplayCheckbox) {
      autoplayCheckbox.addEventListener('change', (e) => {
        this.autoplay = e.target.checked;
        localStorage.setItem('musicAutoplay', this.autoplay);
        this.showToast(this.autoplay ? '已开启自动播放' : '已关闭自动播放');
      });
    }

    // 进度条
    const progressBar = document.getElementById('music-progress-bar');

    const handleStart = (e) => {
      this.isDragging = true;
    };

    const handleMove = (e) => {
      if (!this.isDragging) return;
      const rect = progressBar.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      let percent = (clientX - rect.left) / rect.width;
      percent = Math.max(0, Math.min(1, percent));
      this.seek(percent);
    };

    const handleEnd = () => {
      if (this.isDragging) {
        this.isDragging = false;
      }
    };

    progressBar.addEventListener('mousedown', handleStart);
    progressBar.addEventListener('touchstart', handleStart);
    document.addEventListener('mousemove', handleMove);
    document.addEventListener('touchmove', handleMove);
    document.addEventListener('mouseup', handleEnd);
    document.addEventListener('touchend', handleEnd);

    // 进度条点击
    progressBar.addEventListener('click', (e) => {
      if (this.isDragging) return;
      const rect = progressBar.getBoundingClientRect();
      const percent = (e.clientX - rect.left) / rect.width;
      this.seek(percent);
    });

    // 音量控制
    const volumeBar = document.getElementById('music-volume-bar');
    volumeBar.addEventListener('click', (e) => {
      const rect = volumeBar.getBoundingClientRect();
      const percent = (e.clientX - rect.left) / rect.width;
      this.setVolume(percent);
    });

    // 静音按钮
    document.getElementById('music-mute').addEventListener('click', () => {
      this.toggleMute();
    });

    // 点击外部收起
    document.addEventListener('click', (e) => {
      if (this.isExpanded && !this.container.contains(e.target)) {
        this.toggleExpand();
      }
    });
  }

  // 展开/收起播放器
  toggleExpand() {
    this.isExpanded = !this.isExpanded;
    if (this.isExpanded) {
      this.container.classList.remove('music-player-collapsed');
      this.container.classList.add('music-player-expanded-active');
    } else {
      this.container.classList.add('music-player-collapsed');
      this.container.classList.remove('music-player-expanded-active');
    }
  }

  // 切换播放列表显示
  togglePlaylist() {
    const playlist = document.getElementById('music-playlist');
    const isVisible = playlist.style.display !== 'none';
    playlist.style.display = isVisible ? 'none' : 'block';
    const arrow = document.querySelector('#music-list-toggle svg');
    arrow.style.transform = isVisible ? 'rotate(0deg)' : 'rotate(90deg)';
  }

  // 渲染播放列表
  renderPlaylist() {
    const container = document.getElementById('music-playlist-items');
    if (!container || this.playlist.length === 0) return;

    container.innerHTML = this.playlist.map((song, index) => `
      <div class="music-playlist-item ${index === this.currentIndex ? 'active' : ''}" data-index="${index}">
        <div class="music-playlist-number">${index + 1}</div>
        <div class="music-playlist-info">
          <div class="music-playlist-title">${song.title}</div>
          <div class="music-playlist-artist">${song.artist}</div>
        </div>
        ${index === this.currentIndex ? '<div class="music-playlist-playing">♪</div>' : ''}
      </div>
    `).join('');

    // 绑定点击事件
    container.querySelectorAll('.music-playlist-item').forEach(item => {
      item.addEventListener('click', () => {
        const index = parseInt(item.dataset.index);
        this.play(index);
      });
    });
  }

  // 播放指定索引的歌曲
  play(index, startTime = null) {
    if (this.playlist.length === 0) return;

    // 保存当前歌曲进度（如果是切换歌曲）
    if (index !== this.currentIndex && this.audio.src) {
      this.saveProgress();
    }

    // 确保索引在有效范围内
    if (index < 0) index = this.playlist.length - 1;
    if (index >= this.playlist.length) index = 0;

    // 保存当前歌曲索引
    this.currentIndex = index;
    localStorage.setItem('currentMusicIndex', index);

    const song = this.playlist[index];

    // 设置目标播放时间
    if (startTime !== null && startTime > 0) {
      this.targetCurrentTime = startTime;
    } else {
      this.targetCurrentTime = 0;
    }

    // 设置音频源
    this.audio.src = song.src;
    
    // 手机端需要显式加载元数据
    this.audio.load();

    // 更新UI
    this.updateSongInfo(song);

    // 播放
    const playPromise = this.audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          this.isPlaying = true;
          this.updatePlayButton();
          this.startDiscAnimation();
        })
        .catch(error => {
          // 自动播放被浏览器阻止，这是正常的，不显示错误
          if (error.name === 'NotAllowedError') {
            console.log('播放被阻止，需要用户交互后才能播放');
          } else {
            console.error('播放失败:', error);
          }
          this.isPlaying = false;
          this.updatePlayButton();
          this.stopDiscAnimation();
        });
    }
  }

  // 恢复播放状态（用于页面重新可见时）
  restorePlaybackState() {
    console.log('恢复播放状态...');
    
    if (this.audio) {
      // 强制重新加载音频元数据（手机端可能被回收）
      if (this.audio.src) {
        const currentDuration = this.audio.duration;
        console.log('当前时长:', currentDuration);
        
        // 如果时长无效，尝试重新加载
        if (!currentDuration || !isFinite(currentDuration) || currentDuration <= 0) {
          console.log('时长无效，重新加载音频');
          const currentSrc = this.audio.src;
          this.audio.src = currentSrc;
          this.audio.load();
        } else {
          // 时长有效，更新显示
          this.updateDuration();
        }
      }
      
      // 恢复进度显示
      if (this.audio.currentTime >= 0) {
        this.updateProgress();
      }
    }
    
    // 恢复播放按钮状态
    this.updatePlayButton();
  }

  // 开始光碟旋转动画
  startDiscAnimation() {
    const disc = document.getElementById('music-disc');
    const expandedDisc = document.getElementById('music-expanded-disc');
    if (disc) disc.classList.add('playing');
    if (expandedDisc) expandedDisc.classList.add('playing');
  }

  // 停止光碟旋转动画
  stopDiscAnimation() {
    const disc = document.getElementById('music-disc');
    const expandedDisc = document.getElementById('music-expanded-disc');
    if (disc) disc.classList.remove('playing');
    if (expandedDisc) expandedDisc.classList.remove('playing');
  }

  // 暂停
  pause() {
    this.audio.pause();
    this.isPlaying = false;
    this.updatePlayButton();
    this.stopDiscAnimation();
    // 保存进度
    this.saveProgress();
  }

  // 切换播放/暂停
  togglePlay() {
    if (this.playlist.length === 0) return;
    
    if (this.isPlaying) {
      this.pause();
    } else {
      if (!this.audio.src && this.playlist.length > 0) {
        this.play(this.currentIndex);
      } else {
        this.audio.play();
        this.isPlaying = true;
        this.updatePlayButton();
        this.startDiscAnimation();
      }
    }
  }

  // 上一首
  prev() {
    // 保存当前进度
    this.saveProgress();
    if (this.playMode === 'random') {
      // 随机模式下随机选择上一首
      this.playRandom();
    } else {
      this.play(this.currentIndex - 1);
    }
  }

  // 下一首
  next() {
    // 保存当前进度
    this.saveProgress();
    if (this.playMode === 'random') {
      // 随机模式下随机选择下一首
      this.playRandom();
    } else {
      this.play(this.currentIndex + 1);
    }
  }

  // 跳转到指定进度
  seek(percent) {
    if (!this.audio.duration) return;
    const time = percent * this.audio.duration;
    this.audio.currentTime = time;
    this.updateProgress();
    // 保存进度
    localStorage.setItem('musicCurrentTime', time);
  }

  // 设置音量
  setVolume(percent) {
    this.volume = Math.max(0, Math.min(1, percent));
    this.audio.volume = this.volume;
    localStorage.setItem('musicVolume', this.volume);
    this.updateVolumeUI();
  }

  // 切换静音
  toggleMute() {
    if (this.audio.volume > 0) {
      this.lastVolume = this.audio.volume;
      this.setVolume(0);
    } else {
      this.setVolume(this.lastVolume || 0.5);
    }
  }

  // 更新歌曲信息
  updateSongInfo(song) {
    const titleEl = document.getElementById('music-title');
    const artistEl = document.getElementById('music-artist');
    const titleExpandedEl = document.getElementById('music-title-expanded');
    const artistExpandedEl = document.getElementById('music-artist-expanded');
    
    if (titleEl) titleEl.textContent = song.title || '未知歌曲';
    if (artistEl) artistEl.textContent = song.artist || '点击展开';
    if (titleExpandedEl) titleExpandedEl.textContent = song.title || '未知歌曲';
    if (artistExpandedEl) artistExpandedEl.textContent = song.artist || '未知艺术家';
    
    // 更新光碟封面背景
    this.updateDiscCover(song.cover);
    
    // 更新播放列表高亮
    this.renderPlaylist();
  }

  // 更新光碟封面
  updateDiscCover(coverUrl) {
    const discs = document.querySelectorAll('.disc-inner');
    discs.forEach(disc => {
      if (coverUrl) {
        disc.style.backgroundImage = `url(${coverUrl})`;
        disc.style.backgroundSize = 'cover';
        disc.style.backgroundPosition = 'center';
      } else {
        disc.style.backgroundImage = '';
        disc.style.background = 'linear-gradient(135deg, var(--primary-gold), var(--primary-gold-dark))';
      }
    });
  }

  // 更新播放按钮状态
  updatePlayButton() {
    const playIconMini = document.getElementById('play-icon-mini');
    const pauseIconMini = document.getElementById('pause-icon-mini');
    const playIcon = document.getElementById('play-icon');
    const pauseIcon = document.getElementById('pause-icon');
    const wave = document.getElementById('music-mini-wave');
    
    if (playIconMini && pauseIconMini) {
      playIconMini.style.display = this.isPlaying ? 'none' : 'block';
      pauseIconMini.style.display = this.isPlaying ? 'block' : 'none';
    }
    
    if (playIcon && pauseIcon) {
      playIcon.style.display = this.isPlaying ? 'none' : 'block';
      pauseIcon.style.display = this.isPlaying ? 'block' : 'none';
    }
    
    // 波形动画
    if (wave) {
      wave.classList.toggle('playing', this.isPlaying);
    }
  }

  // 更新进度
  updateProgress() {
    if (!this.audio.duration) return;
    
    const percent = this.audio.currentTime / this.audio.duration;
    const progressEl = document.getElementById('music-progress');
    const handleEl = document.getElementById('music-progress-handle');
    const currentEl = document.getElementById('music-current');

    if (progressEl) progressEl.style.width = `${percent * 100}%`;
    if (handleEl) handleEl.style.left = `calc(${percent * 100}% - 6px)`;
    if (currentEl) currentEl.textContent = this.formatTime(this.audio.currentTime);
  }

  // 更新总时长
  updateDuration() {
    const durationEl = document.getElementById('music-duration');
    if (durationEl && this.audio) {
      const duration = this.audio.duration;
      // 确保时长是有效数字且大于0
      if (duration && isFinite(duration) && !isNaN(duration) && duration > 0) {
        const formattedTime = this.formatTime(duration);
        durationEl.textContent = formattedTime;
        console.log('更新时长:', formattedTime, '原始值:', duration);
      } else {
        // 如果时长无效，显示默认值并尝试重新加载
        durationEl.textContent = '0:00';
        console.log('时长无效:', duration, '准备重新加载');
      }
    }
  }

  // 更新音量UI
  updateVolumeUI() {
    const volumeEl = document.getElementById('music-volume');
    const volumeIcon = document.getElementById('volume-icon');
    const muteIcon = document.getElementById('mute-icon');

    if (volumeEl) volumeEl.style.width = `${this.volume * 100}%`;
    if (volumeIcon && muteIcon) {
      volumeIcon.style.display = this.volume > 0 ? 'block' : 'none';
      muteIcon.style.display = this.volume > 0 ? 'none' : 'block';
    }
  }

  // 格式化时间
  formatTime(seconds) {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  // 加载保存的状态
  loadSavedState() {
    // 恢复上次播放的歌曲索引
    const savedIndex = localStorage.getItem('currentMusicIndex');
    if (savedIndex !== null) {
      this.currentIndex = parseInt(savedIndex);
      if (this.currentIndex >= this.playlist.length) {
        this.currentIndex = 0;
      }
    }

    // 如果有播放列表，预加载第一首歌的信息
    if (this.playlist.length > 0 && this.container) {
      this.updateSongInfo(this.playlist[this.currentIndex]);
    }
  }

  // 销毁播放器
  destroy() {
    // 清理定时器
    if (this.saveProgressInterval) {
      clearInterval(this.saveProgressInterval);
      this.saveProgressInterval = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    if (this.container) {
      this.container.remove();
    }
  }
}

// 页面加载完成后初始化播放器
document.addEventListener('DOMContentLoaded', () => {
  // 检查页面是否需要音乐播放器
  const noPlayerPages = ['/login', '/register'];
  const currentPath = window.location.pathname;
  
  if (!noPlayerPages.includes(currentPath)) {
    window.musicPlayer = new MusicPlayer({
      autoplay: true, // 默认自动播放
      showPlayer: true
    });
  }
});
