// 游戏主类
class RacingGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.width = 1280;  // 固定宽度
        this.height = 720;  // 固定高度
        
        // 游戏状态
        this.gameState = 'menu'; // menu, playing, paused, gameOver, shop, countdown
        this.countdown = 0; // 倒计时（3, 2, 1, 0）
        this.countdownTimer = 0; // 倒计时计时器
        this.currentLevel = 1;
        this.coins = 0;
        this.totalStars = 0; // 累计星星（用于解锁下一关）
        this.timeLeft = 60;
        this.stars = 3;
        this.startTime = Date.now();
        this.gameStarted = false;
        
        // 每关的金币要求（第一关100，后续每关+20）
        this.coinRequirements = [];
        // 三个关卡的金币要求：第一关100个，第二关120个，第三关140个
        this.coinRequirements[1] = 100;
        this.coinRequirements[2] = 120;
        this.coinRequirements[3] = 140;
        
        // 每关的汽车寿命要求（第一关6，后续每关+1，最多8）
        this.healthRequirements = [];
        this.healthRequirements[1] = 6;
        this.healthRequirements[2] = 7;
        this.healthRequirements[3] = 8;
        
        // 赛道相关
        this.trackLength = 12000; // 赛道总长度，基础长度（更长）
        this.cameraY = 0; // 相机Y位置
        this.starCostPerLevel = 2; // 解锁下一关消耗星星
        this.coinCostPerLevel = 20; // 解锁下一关消耗金币
        // 赛道现在是固定的直线，来自background.png
        this.prevUpdateTs = Date.now(); // 上一帧时间戳
        // 撞击反馈
        this.shakeTimeMs = 0;
        this.shakeIntensity = 0;
        this.lastImpactAt = 0;
        // 配件等级
        this.speedPartLevel = 0; // 加速配件：提升最大速度与加速度、初始速度
        this.armorPartLevel = 0; // 防撞配件：降低伤害、降低减速
        
        // 购买成功弹窗
        this.purchasePopup = null;
        this.purchasePopupTime = 0;
        
        // 生命值持久化
        this.persistentHealth = 100; // 持久化的生命值
        this.persistentHitCount = 0; // 持久化的碰撞次数

        // 赛道为环形样式，但超过终点即通关
        this.isLoopTrack = false;
        this.lastCarYForLap = null;

        // 升级/属性
        this.initSpeedLevel = 0;
        this.accelLevel = 0;
        
        // 初始化游戏对象
        this.car = new Car(this.width / 2, this.height - 100);
        this.coinsList = [];
        this.obstacles = [];
        this.boosters = [];
        this.particles = [];
        this.roadLines = [];
        
        // 加速器效果相关
        this.boostActive = false;
        this.boostEndTime = 0;
        this.boostSpeedBonus = 0;
        
        // 键盘控制
        this.keys = {};
        
        // 背景音乐控制
        this.bgm = document.getElementById('bgm');
        this.bgm.volume = 0.3; // 设置音量为30%
        
        // 图片资源
        this.images = {};
        this.loadImages();
        
        this.setupEventListeners();
        
        // 生成游戏对象
        this.generateLevel();
        
        // 开始游戏循环
        this.gameLoop();
    }
    
    setupEventListeners() {
        // 键盘事件
        document.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            
            // 如果显示购买弹窗，按任意键关闭
            if (this.purchasePopup && this.purchasePopupTime > 0) {
                this.purchasePopup = null;
                this.purchasePopupTime = 0;
                this.hideHTMLPopup();
            }
            
            e.preventDefault();
        });
        
        document.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
        
        // UI按钮事件
        document.getElementById('startBtn').addEventListener('click', () => {
            this.startGame();
        });
        
        document.getElementById('pauseBtn').addEventListener('click', () => {
            this.togglePause();
        });
        
        document.getElementById('shopBtn').addEventListener('click', () => {
            this.openShop();
        });
        
        document.getElementById('nextLevelBtn').addEventListener('click', () => {
            this.nextLevel();
        });
        
        document.getElementById('restartBtn').addEventListener('click', () => {
            this.restart();
        });
        
        document.getElementById('closeShopBtn').addEventListener('click', () => {
            this.closeShop();
        });
        
        document.getElementById('repairBtn').addEventListener('click', () => {
            this.repairCar();
        });
        
        // 老按钮可能不存在，避免报错
        
        document.getElementById('upgradeHealthBtn').addEventListener('click', () => {
            this.upgradeHealth();
        });
        const btnSpeedPart = document.getElementById('buySpeedPartBtn');
        if (btnSpeedPart) btnSpeedPart.addEventListener('click', () => this.buyOrUpgradeSpeedPart());
        const btnArmorPart = document.getElementById('buyArmorPartBtn');
        if (btnArmorPart) btnArmorPart.addEventListener('click', () => this.buyOrUpgradeArmorPart());
    }
    
    // 加载图片资源
    loadImages() {
        const imageFiles = {
            background: 'ASSET/background.png',
            box: 'ASSET/box.png',
            car1: 'ASSET/car1.png',
            car2: 'ASSET/car2.png',
            car3: 'ASSET/car3.png',
            car4: 'ASSET/car4.png',
            car5: 'ASSET/car5.png',
            coin: 'ASSET/coin.png'
        };
        
        let loadedCount = 0;
        const totalImages = Object.keys(imageFiles).length;
        
        Object.entries(imageFiles).forEach(([key, path]) => {
            const img = new Image();
            img.onload = () => {
                loadedCount++;
                console.log(`图片加载完成: ${key} (${loadedCount}/${totalImages})`);
            };
            img.onerror = () => {
                console.error(`图片加载失败: ${key} - ${path}`);
            };
            img.src = path;
            this.images[key] = img;
        });
    }
    
    // 音乐控制方法
    playBGM() {
        if (this.bgm) {
            this.bgm.play().catch(e => {
                console.log('音乐播放失败，可能需要用户交互:', e);
            });
        }
    }
    
    pauseBGM() {
        if (this.bgm) {
            this.bgm.pause();
        }
    }
    
    stopBGM() {
        if (this.bgm) {
            this.bgm.pause();
            this.bgm.currentTime = 0;
        }
    }
    
    startGame() {
        this.gameState = 'countdown';
        this.countdown = 3; // 3秒倒计时
        this.countdownTimer = 0;
        this.gameStarted = true;
        this.startTime = Date.now();
        document.getElementById('startBtn').style.display = 'none';
        document.getElementById('pauseBtn').style.display = 'inline-block';
        
        // 开始播放背景音乐
        this.playBGM();
        
        // 生成新关卡和AI小车
        this.generateLevel();
        this.car = new Car(this.width / 2, this.height - 100); // 玩家在中心位置
        this.car.speed = 0; // 倒计时期间静止
        
        // 应用配件升级效果
        this.car.maxSpeed = 14 + this.speedPartLevel * 2;
        this.car.maxHitCount = 10 + this.armorPartLevel;
        
        // 恢复持久化的生命值和碰撞次数
        this.car.health = this.persistentHealth;
        this.car.hitCount = this.persistentHitCount;
        
        // 重置相机位置到屏幕底端
        this.cameraY = this.height - 100;
    }
    
    generateLevel() {
        this.coinsList = [];
        this.obstacles = [];
        this.boosters = [];
        this.roadLines = [];
        this.aiCars = [];
        this.cameraY = 0;
        // 根据关卡增长赛道长度：第一关赛道长度 + 关卡数 * 3
        const baseTrackLength = 12000; // 第一关赛道长度
        this.trackLength = baseTrackLength + this.currentLevel * 3;
        this.lastCarYForLap = this.car ? this.car.y : 0;
        
        // 生成长赛道上的金币（分布在赛道内，静止不动）
        // 每个关卡的金币数量：第一关45个，第二关60个，第三关75个（增加0.5倍）
        const coinCounts = [45, 60, 75];
        const coinCount = coinCounts[this.currentLevel - 1] || 30;
        for (let i = 0; i < coinCount; i++) {
            const wy = -Math.random() * this.trackLength - 100;
            const cx = this.width / 2; // 固定中心线
            const x = cx + (Math.random() * 2 - 1) * 400; // 在赛道宽度内分布
            this.coinsList.push(new Coin(x, wy));
        }
        
        // 生成长赛道上的障碍物（多类型，分布在赛道内，静止不动）
        // 每个关卡的障碍物数量：第一关54个，第二关90个，第三关136个（增加至两倍，越来越密集）
        const obstacleCounts = [54, 90, 136];
        const obstacleCount = obstacleCounts[this.currentLevel - 1] || 18;
        const obstacleTypes = ['cone', 'barrel', 'block'];
        for (let i = 0; i < obstacleCount; i++) {
            const wy = -Math.random() * this.trackLength - 100;
            const cx = this.width / 2; // 固定中心线
            const x = cx + (Math.random() * 2 - 1) * 400; // 在赛道宽度内分布
            const type = obstacleTypes[Math.floor(Math.random() * obstacleTypes.length)];
            this.obstacles.push(new Obstacle(x, wy, type));
        }

        // 生成加速器（每关3个）
        for (let i = 0; i < 3; i++) {
            const wy = -Math.random() * this.trackLength - 100;
            const cx = this.width / 2; // 固定中心线
            const x = cx + (Math.random() * 2 - 1) * 400; // 在赛道宽度内分布
            this.boosters.push(new Booster(x, wy));
        }

        // 赛道现在是直线，不需要复杂的风险收益分段
        
        // 生成AI赛车
        this.generateAICars();
        
        // 道路标线现在由background.png提供
        
        // 重置时间：第一关规定时长 + 关卡数 * 2
        const baseTime = 60; // 第一关规定时长60秒
        this.timeLeft = baseTime + this.currentLevel * 2;
        this.startTime = Date.now();
    }

    
    // 生成AI赛车
    generateAICars() {
        this.aiCars = [];
        const aiCount = 4; // 固定4辆AI车
        
        for (let i = 0; i < aiCount; i++) {
            // AI小车分散在不同位置，避免聚集
            const startY = this.height - 100 - i * 150; // 分散Y位置
            const roadCenter = this.width / 2; // 固定中心线
            
            // 为每辆AI小车分配不同的车道和起始位置
            let startX;
            const laneOffset = (i % 3 - 1) * 300; // -1, 0, 1 对应左、中、右车道（放大两倍）
            startX = roadCenter + laneOffset + (Math.random() - 0.5) * 200; // 添加随机偏移（放大两倍）
            
            // 确保在赛道范围内
            startX = Math.max(150, Math.min(this.width - 150, startX));
            
            this.aiCars.push(new AICar(startX, startY, i));
        }
    }
    
    update() {
        if (this.gameState !== 'playing' && this.gameState !== 'countdown') return;
        const now = Date.now();
        const dt = Math.min(0.05, (now - this.prevUpdateTs) / 1000); // 最多按50ms步长，避免穿透
        this.prevUpdateTs = now;
        
        // 倒计时处理
        if (this.gameState === 'countdown') {
            this.countdownTimer += dt;
            if (this.countdownTimer >= 1.0) {
                this.countdownTimer = 0;
                this.countdown--;
                if (this.countdown <= 0) {
                    this.gameState = 'playing';
                }
            }
            return; // 倒计时期间不更新赛车
        }
        
        // 更新赛车
        // 将升级加成传递给赛车（加速配件影响最大速度与加速度）
        const accelBonus = this.accelLevel * 0.04 + this.speedPartLevel * 0.03;
        this.car.maxSpeed = 5 + this.speedPartLevel * 0.6; // 动态最大速度
        this.car.update(this.keys, accelBonus);
        
        // 更新AI赛车（确保4辆AI全程参与）
        this.aiCars.forEach(aiCar => {
            // 倒计时期间AI也静止
            if (this.gameState === 'countdown') {
                aiCar.speed = 0;
            } else {
                // 比赛开始后AI正常更新，保持各自轨迹
                // 移除重定位逻辑，让AI保持独立轨迹
                
                // 如果AI小车落后太远，重新生成到赛道前方
                if (this.car.y - aiCar.y > 800) {
                    // 重新生成到玩家前方，但保持分散
                    aiCar.y = this.car.y - 400 - Math.random() * 200;
                    const roadCenter = this.width / 2;
                    const laneOffset = (aiCar.id % 3 - 1) * 300;
                    aiCar.x = roadCenter + laneOffset + (Math.random() - 0.5) * 200;
                    aiCar.x = Math.max(150, Math.min(this.width - 150, aiCar.x));
                    aiCar.speed = 3.5 + Math.random() * 1.5; // 大幅提高重定位时的速度
                }
                
                aiCar.update(this.car, this.coinsList, this.obstacles, this.getRoadCenterX.bind(this), this.aiCars);
            }
        });
        
        // 更新相机位置（确保AI全程可见）
        if (this.gameState === 'countdown') {
            // 倒计时期间相机固定在屏幕底端
            this.cameraY = this.height - 100;
        } else {
            // 比赛开始后相机跟随玩家
            // 相机跟随小车移动，让小车始终在屏幕底部固定位置
            this.cameraY = this.car.y - this.height + 100;
        }
        if (this.shakeTimeMs > 0) {
            this.shakeTimeMs -= (dt * 1000);
            if (this.shakeTimeMs < 0) this.shakeTimeMs = 0;
        }
        
        // 更新粒子效果
        this.particles = this.particles.filter(particle => {
            particle.update();
            return particle.life > 0;
        });
        
        // 碰撞检测
        this.checkCollisions(dt);
        
        // AI与玩家碰撞检测
        this.checkAICollisions(dt);
        
        // 检查AI与玩家碰撞
        this.checkPlayerAICollisions(dt);
        
        // 检查AI小车之间的碰撞
        this.checkAIAICollisions(dt);
        
        // 更新UI
        this.updateUI();
        // 无圈数显示
        
        // 更新购买弹窗
        if (this.purchasePopupTime > 0) {
            this.purchasePopupTime -= dt * 1000;
            if (this.purchasePopupTime <= 0) {
                this.purchasePopup = null;
            }
        }
        
        // 检查游戏结束条件
        this.checkGameEnd();
        
        // 更新倒计时
        this.updateTimer();
    }
    
    updateTimer() {
        if (this.gameStarted) {
            const elapsed = (Date.now() - this.startTime) / 1000;
            this.timeLeft = Math.max(0, 60 - elapsed);
        }
    }
    
    checkCollisions(dt) {
        // 检查玩家金币碰撞
        this.coinsList = this.coinsList.filter(coin => {
            if (this.car.collidesWith(coin)) {
                this.coins += 10;
                this.createParticles(coin.x, coin.y, '#FFD700');
                return false;
            }
            return true;
        });
        
        // 检查AI金币碰撞
        this.coinsList = this.coinsList.filter(coin => {
            let collected = false;
            this.aiCars.forEach(aiCar => {
                if (aiCar.collidesWith(coin)) {
                    this.createParticles(coin.x, coin.y, '#FFD700');
                    collected = true;
                }
            });
            return !collected;
        });
        
        // 检查玩家障碍物碰撞
        this.obstacles.forEach(obstacle => {
            if (this.car.collidesWith(obstacle)) {
                // 检查碰撞冷却时间，避免持续碰撞
                const now = Date.now();
                const impactCooldownMs = 1000; // 1秒冷却时间
                if (now - this.lastImpactAt > impactCooldownMs) {
                    this.lastImpactAt = now;
                    
                    // 碰撞一次减一次寿命
                    this.car.takeDamage(1);
                    // 更新持久化数据
                    this.persistentHealth = this.car.health;
                    this.persistentHitCount = this.car.hitCount;
                    
                    // 碰撞后立即停下
                    this.car.speed = 0;
                    
                    // 后退一点
                    this.car.y += 20;
                    
                    // 相机抖动
                    this.shakeTimeMs = 200;
                    this.shakeIntensity = 8;
                    
                    // 创建碰撞粒子效果
                    this.createParticles(obstacle.x, obstacle.y, '#FF4444');
                }
            }
        });
        
        // 检查AI障碍物碰撞
        this.obstacles.forEach(obstacle => {
            this.aiCars.forEach(aiCar => {
                if (aiCar.collidesWith(obstacle)) {
                    const damage = obstacle.damagePerSecond * dt;
                    if (damage > 0) {
                        aiCar.takeDamage(damage);
                    }
                    const slow = obstacle.slowPerSecond || 2.0;
                    aiCar.speed = Math.max(0.2, aiCar.speed - slow * dt);
                    this.createParticles(obstacle.x, obstacle.y, '#FF4444');
                }
            });
        });
        
        // 检查边界碰撞 - 使用固定赛道边界
        const leftEdge = 100; // 赛道左边界
        const rightEdge = this.width - 100; // 赛道右边界
        const now = Date.now();
        const boundaryCooldownMs = 1000; // 1秒冷却时间
        
        if (this.car.x < leftEdge) {
            this.car.x = leftEdge;
            // 边界碰撞也使用冷却时间
            if (now - this.lastImpactAt > boundaryCooldownMs) {
                this.lastImpactAt = now;
                this.car.takeDamage(1);
                // 更新持久化数据
                this.persistentHealth = this.car.health;
                this.persistentHitCount = this.car.hitCount;
                this.car.speed = 0; // 碰撞后停下
            }
        }
        if (this.car.x + this.car.width > rightEdge) {
            this.car.x = rightEdge - this.car.width;
            // 边界碰撞也使用冷却时间
            if (now - this.lastImpactAt > boundaryCooldownMs) {
                this.lastImpactAt = now;
                this.car.takeDamage(1);
                // 更新持久化数据
                this.persistentHealth = this.car.health;
                this.persistentHitCount = this.car.hitCount;
                this.car.speed = 0; // 碰撞后停下
            }
        }
    }
    
    createParticles(x, y, color) {
        for (let i = 0; i < 8; i++) {
            this.particles.push(new Particle(x, y, color));
        }
    }
    
    updateUI() {
        document.getElementById('level').textContent = this.currentLevel;
        document.getElementById('time').textContent = Math.max(0, Math.floor(this.timeLeft));
        document.getElementById('speed').textContent = Math.round(this.car.speed * 3.6);
        document.getElementById('healthFill').style.width = (this.car.health / this.car.maxHealth * 100) + '%';
        
        // 显示当前关卡的金币要求
        const requiredCoins = this.coinRequirements[this.currentLevel] || 100;
        document.getElementById('coins').textContent = this.coins;
        document.getElementById('coinTarget').textContent = requiredCoins;
        
        // 显示当前关卡的汽车寿命要求
        const requiredHealth = this.healthRequirements[this.currentLevel] || 6;
        const currentHealth = this.car.maxHitCount - this.car.hitCount; // 剩余寿命
        document.getElementById('health').textContent = currentHealth;
        document.getElementById('healthTarget').textContent = requiredHealth;
        
        // 隐藏左下角星星显示，只在游戏结束时显示
        const starsElement = document.getElementById('stars');
        starsElement.textContent = '';
    }
    
    // 显示购买成功弹窗
    showPurchaseSuccess(itemName, cost) {
        this.purchasePopup = {
            item: itemName,
            cost: cost,
            time: 0,
            type: 'success'
        };
        this.purchasePopupTime = 3000; // 显示3秒
        
        // 显示HTML弹窗
        this.showHTMLPopup('success', itemName, cost);
    }
    
    // 显示金币不足弹窗
    showInsufficientFunds(itemName, cost) {
        this.purchasePopup = {
            item: itemName,
            cost: cost,
            time: 0,
            type: 'insufficient'
        };
        this.purchasePopupTime = 3000; // 显示3秒
        
        // 显示HTML弹窗
        this.showHTMLPopup('insufficient', itemName, cost);
    }
    
    // 显示HTML弹窗
    showHTMLPopup(type, itemName, cost) {
        // 创建弹窗元素
        let popup = document.getElementById('purchasePopup');
        if (!popup) {
            popup = document.createElement('div');
            popup.id = 'purchasePopup';
            popup.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.7);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1000;
            `;
            document.body.appendChild(popup);
        }
        
        // 设置弹窗内容
        const bgColor = type === 'success' ? '#4CAF50' : '#f44336';
        const title = type === 'success' ? '购买成功！' : '金币不足！';
        
        popup.innerHTML = `
            <div style="
                background: rgba(255,255,255,0.2);
                color: #333;
                padding: 30px;
                border-radius: 10px;
                text-align: center;
                min-width: 300px;
                box-shadow: 0 4px 20px rgba(0,0,0,0.3);
            ">
                <h2 style="margin: 0 0 20px 0; font-size: 24px;">${title}</h2>
                <p style="margin: 10px 0; font-size: 18px;">${itemName}</p>
                <p style="margin: 10px 0; font-size: 16px;">花费: ${cost} 金币</p>
                ${type === 'insufficient' ? `<p style="margin: 10px 0; font-size: 16px;">当前: ${this.coins} 金币</p>` : ''}
                <p style="margin: 20px 0 0 0; font-size: 14px; opacity: 0.8;">按任意键继续...</p>
            </div>
        `;
        
        popup.style.display = 'flex';
        
        // 3秒后自动隐藏
        setTimeout(() => {
            if (popup) {
                popup.style.display = 'none';
            }
        }, 3000);
    }
    
    // 隐藏HTML弹窗
    hideHTMLPopup() {
        const popup = document.getElementById('purchasePopup');
        if (popup) {
            popup.style.display = 'none';
        }
    }
    
    // 显示条件不足提示弹窗
    showInsufficientConditionPopup(resourceType, required, current) {
        // 创建弹窗元素
        let popup = document.getElementById('conditionPopup');
        if (!popup) {
            popup = document.createElement('div');
            popup.id = 'conditionPopup';
            popup.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.8);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1001;
            `;
            document.body.appendChild(popup);
        }
        
        // 设置弹窗内容
        popup.innerHTML = `
            <div style="
                background: rgba(255,255,255,0.2);
                color: #333;
                padding: 40px;
                border-radius: 15px;
                text-align: center;
                min-width: 400px;
                box-shadow: 0 8px 32px rgba(0,0,0,0.5);
            ">
                <h2 style="margin: 0 0 20px 0; font-size: 28px;">条件不足！</h2>
                <p style="margin: 15px 0; font-size: 20px;">开启下一关需要：</p>
                <p style="margin: 10px 0; font-size: 18px;">⭐ ${this.starCostPerLevel} 颗星星</p>
                <p style="margin: 10px 0; font-size: 18px;">💰 ${this.coinCostPerLevel} 个金币</p>
                <hr style="border: 1px solid rgba(0,0,0,0.3); margin: 20px 0;">
                <p style="margin: 15px 0; font-size: 18px;">您当前拥有：</p>
                <p style="margin: 10px 0; font-size: 18px;">⭐ ${this.totalStars} 颗星星</p>
                <p style="margin: 10px 0; font-size: 18px;">💰 ${this.coins} 个金币</p>
                <hr style="border: 1px solid rgba(0,0,0,0.3); margin: 20px 0;">
                <p style="margin: 20px 0; font-size: 16px; color: #ff6b35;">
                    💡 建议：重新挑战第一关获得更多星星和金币！
                </p>
                <button onclick="document.getElementById('conditionPopup').style.display='none'" 
                        class="button" style="margin-top: 15px;">
                    <span class="lable">知道了</span>
                </button>
            </div>
        `;
        
        popup.style.display = 'flex';
    }
    
    // 计算星星数量 - 基于三个条件
    calculateStars() {
        // 条件1：金币数量（第一关100，第二关120，第三关140）
        const requiredCoins = this.coinRequirements[this.currentLevel] || 100;
        const coinCondition = this.coins >= requiredCoins;
        
        // 条件2：汽车寿命达到要求（第一关6，第二关7，第三关8）
        const requiredHealth = this.healthRequirements[this.currentLevel] || 6;
        const currentHealth = this.car.maxHitCount - this.car.hitCount; // 剩余寿命
        const healthCondition = currentHealth >= requiredHealth;
        
        // 条件3：通关时间 < 60%总时长
        const baseTime = 60; // 第一关规定时长60秒
        const totalTime = baseTime + this.currentLevel * 2; // 关卡时长 = 第一关 + 关卡数 * 2
        const timeUsed = totalTime - this.timeLeft;
        const timePercent = (timeUsed / totalTime) * 100;
        const timeCondition = timePercent < 60;
        
        // 计算星星数量：完成几个任务就获得几个星星
        let stars = 0;
        if (coinCondition) stars++;
        if (healthCondition) stars++;
        if (timeCondition) stars++;
        
        this.stars = stars;
        
        // 调试信息：显示任务完成情况
        console.log(`关卡 ${this.currentLevel} 任务完成情况:`);
        console.log(`金币任务: ${coinCondition ? '✓' : '✗'} (${this.coins}/${requiredCoins})`);
        console.log(`寿命任务: ${healthCondition ? '✓' : '✗'} (${currentHealth}/${requiredHealth})`);
        console.log(`时间任务: ${timeCondition ? '✓' : '✗'} (${timePercent.toFixed(1)}% < 60%)`);
        console.log(`获得星星: ${stars}/3`);
    }
    
    checkGameEnd() {
        // 检查时间结束
        if (this.timeLeft <= 0) {
            this.gameOver(false);
            return;
        }
        
        // 检查生命值
        if (this.car.health <= 0) {
            this.gameOver(false);
            return;
        }
        
        // 超过终点线判定通关
        if (this.car.y <= -this.trackLength) {
            this.gameOver(true);
            return;
        }
    }
    
    gameOver(success) {
        this.gameState = 'gameOver';
        // 停止背景音乐
        this.stopBGM();
        
        const panel = document.getElementById('gameOverPanel');
        const title = document.getElementById('gameOverTitle');
        const message = document.getElementById('gameOverMessage');
        const finalStars = document.getElementById('finalStars');
        const finalCoins = document.getElementById('finalCoins');
        const nextBtn = document.getElementById('nextLevelBtn');
        
        panel.style.display = 'block';
        
        // 重新计算星星（确保使用最新数据）
        this.calculateStars();
        
        // 获取详细条件信息用于显示
        const requiredCoins = this.coinRequirements[this.currentLevel] || 100;
        const requiredHealth = this.healthRequirements[this.currentLevel] || 6;
        const currentHealth = this.car.maxHitCount - this.car.hitCount; // 剩余寿命
        const baseTime = 60; // 第一关规定时长60秒
        const totalTime = baseTime + this.currentLevel * 2; // 关卡时长 = 第一关 + 关卡数 * 2
        const timeUsed = totalTime - this.timeLeft;
        const timePercent = (timeUsed / totalTime) * 100;
        
        const coinStatus = this.coins >= requiredCoins ? '✓' : '✗';
        const healthStatus = currentHealth >= requiredHealth ? '✓' : '✗';
        const timeStatus = timePercent < 60 ? '✓' : '✗';
        
        if (success) {
            // 显示hero通关动画
            const heroAnimation = document.getElementById('heroAnimation');
            if (heroAnimation) {
                heroAnimation.style.display = 'block';
            }
            
            if (this.currentLevel >= 3) {
                // 第三关通关，显示全通关信息
                title.textContent = '全通关！';
                message.innerHTML = `恭喜你完成了所有关卡！<br/>
                金币: ${this.coins}/${requiredCoins} ${coinStatus}<br/>
                寿命: ${currentHealth}/${requiredHealth} ${healthStatus}<br/>
                时间: ${timePercent.toFixed(1)}% ${timeStatus}<br/>
                <br/>⭐ 获得 ${this.stars} 颗星星 ⭐<br/>
                <br/>🎉 游戏通关！🎉`;
                
                // 隐藏下一关按钮
                nextBtn.style.display = 'none';
            } else {
                title.textContent = '关卡完成！';
                message.innerHTML = `恭喜你完成了这一关！<br/>
                金币: ${this.coins}/${requiredCoins} ${coinStatus}<br/>
                寿命: ${currentHealth}/${requiredHealth} ${healthStatus}<br/>
                时间: ${timePercent.toFixed(1)}% ${timeStatus}<br/>
                <br/>⭐ 获得 ${this.stars} 颗星星 ⭐`;
            }
            
            // 结算星星：累加到总星星
            this.totalStars += this.stars;
        } else {
            // 隐藏hero动画（失败时不显示）
            const heroAnimation = document.getElementById('heroAnimation');
            if (heroAnimation) {
                heroAnimation.style.display = 'none';
            }
            
            title.textContent = '游戏结束';
            message.innerHTML = `时间到了或赛车损坏！<br/>
            金币: ${this.coins}/${requiredCoins} ${coinStatus}<br/>
            寿命: ${currentHealth}/${requiredHealth} ${healthStatus}<br/>
            时间: ${timePercent.toFixed(1)}% ${timeStatus}<br/>
            <br/>⭐ 获得 ${this.stars} 颗星星 ⭐`;
        }
        
        // 结算金币与实时一致（不额外增加）
        finalCoins.textContent = this.coins;
        
        // 显示星星（通关或失败时都显示）
        const starText = '★'.repeat(this.stars) + '☆'.repeat(3 - this.stars);
        finalStars.textContent = starText;

        // 根据星星是否足够启用/禁用“下一关”
        if (success && this.totalStars >= this.starCostPerLevel && this.coins >= this.coinCostPerLevel) {
            nextBtn.disabled = false;
            nextBtn.textContent = `下一关（消耗${this.starCostPerLevel}星 + ${this.coinCostPerLevel}金）`;
        } else if (success) {
            nextBtn.disabled = true;
            if (this.totalStars < this.starCostPerLevel) {
                nextBtn.textContent = `星星不足（需要${this.starCostPerLevel}）`;
            } else if (this.coins < this.coinCostPerLevel) {
                nextBtn.textContent = `金币不足（需要${this.coinCostPerLevel}）`;
            }
        } else {
            nextBtn.disabled = false;
            nextBtn.textContent = '下一关';
        }
    }
    
    nextLevel() {
        // 检查是否已达到最大关卡数
        if (this.currentLevel >= 3) {
            // 已经是最后一关，显示通关信息
            alert('恭喜！您已完成所有关卡！');
            return;
        }
        
        // 校验星星和金币是否足够
        if (this.totalStars < this.starCostPerLevel) {
            // 星星不足，显示提示弹窗
            this.showInsufficientConditionPopup('星星', this.starCostPerLevel, this.totalStars);
            return;
        }
        
        if (this.coins < this.coinCostPerLevel) {
            // 金币不足，显示提示弹窗
            this.showInsufficientConditionPopup('金币', this.coinCostPerLevel, this.coins);
            return;
        }
        
        // 扣除星星和金币
        this.totalStars -= this.starCostPerLevel;
        this.coins -= this.coinCostPerLevel;

        this.currentLevel++;
        this.gameState = 'playing';
        this.gameStarted = true;
        this.startTime = Date.now();
        document.getElementById('gameOverPanel').style.display = 'none';
        
        // 隐藏hero动画
        const heroAnimation = document.getElementById('heroAnimation');
        if (heroAnimation) {
            heroAnimation.style.display = 'none';
        }
        
        // 重新开始播放背景音乐
        this.playBGM();
        
        // 生成新关卡
        this.generateLevel();
        
        // 重置汽车位置到起点
        this.car = new Car(this.width / 2, this.height - 100);
        this.car.speed = 0; // 初始静止
        
        // 应用配件升级效果
        this.car.maxSpeed = 14 + this.speedPartLevel * 2;
        this.car.maxHitCount = 10 + this.armorPartLevel;
        
        // 恢复持久化的生命值和碰撞次数
        this.car.health = this.persistentHealth;
        this.car.hitCount = this.persistentHitCount;
        
        // 重置相机位置到起点
        this.cameraY = this.height - 100;
    }
    
    restart() {
        this.currentLevel = 1;
        this.coins = 0;
        this.car = new Car(this.width / 2, this.height - 100);
        
        // 重置持久化数据
        this.persistentHealth = 100;
        this.persistentHitCount = 0;
        
        // 应用配件升级效果
        this.car.maxSpeed = 14 + this.speedPartLevel * 2;
        this.car.maxHitCount = 10 + this.armorPartLevel;
        
        // 恢复持久化的生命值和碰撞次数
        this.car.health = this.persistentHealth;
        this.car.hitCount = this.persistentHitCount;
        
        this.gameState = 'menu';
        this.gameStarted = false;
        // 停止背景音乐
        this.stopBGM();
        document.getElementById('gameOverPanel').style.display = 'none';
        
        // 隐藏hero动画
        const heroAnimation = document.getElementById('heroAnimation');
        if (heroAnimation) {
            heroAnimation.style.display = 'none';
        }
        document.getElementById('startBtn').style.display = 'inline-block';
        document.getElementById('pauseBtn').style.display = 'none';
        this.generateLevel();
    }
    
    togglePause() {
        if (this.gameState === 'playing') {
            this.gameState = 'paused';
            document.getElementById('pauseBtn').textContent = '继续';
            // 暂停音乐
            this.pauseBGM();
        } else if (this.gameState === 'paused') {
            this.gameState = 'playing';
            document.getElementById('pauseBtn').textContent = '暂停';
            // 继续播放音乐
            this.playBGM();
        }
    }
    
    openShop() {
        this.gameState = 'shop';
        document.getElementById('shopPanel').style.display = 'block';
        document.getElementById('shopCoins').textContent = this.coins;
        const shopStarsEl = document.getElementById('shopStars');
        if (shopStarsEl) shopStarsEl.textContent = this.totalStars;
        
        // 更新配件等级显示
        const sPart = document.getElementById('statSpeedPart');
        const aPart = document.getElementById('statArmorPart');
        if (sPart) sPart.textContent = this.speedPartLevel;
        if (aPart) aPart.textContent = this.armorPartLevel;
        
        // 更新赛车属性显示
        this.updateCarStatsDisplay();
        
        // 更新按钮文本显示价格
        const speedBtn = document.getElementById('buySpeedPartBtn');
        const armorBtn = document.getElementById('buyArmorPartBtn');
        const repairBtn = document.getElementById('repairBtn');
        
        if (speedBtn) speedBtn.textContent = `购买/升级 加速配件 (30金币)`;
        if (armorBtn) armorBtn.textContent = `购买/升级 防撞配件 (30金币)`;
        if (repairBtn) repairBtn.textContent = `修理赛车 (50金币)`;
    }
    
    closeShop() {
        this.gameState = this.gameStarted ? 'playing' : 'menu';
        document.getElementById('shopPanel').style.display = 'none';
    }
    
    repairCar() {
        if (this.coins >= 50) {
            this.coins -= 50;
            this.car.health = this.car.maxHealth;
            this.car.hitCount = 0; // 重置碰撞次数
            
            // 更新持久化数据
            this.persistentHealth = this.car.health;
            this.persistentHitCount = this.car.hitCount;
            
            // 显示购买成功弹窗
            this.showPurchaseSuccess('赛车修理', 50);
            
            // 更新商店显示
            document.getElementById('shopCoins').textContent = this.coins;
            
            // 更新赛车属性显示
            this.updateCarStatsDisplay();
        } else {
            // 显示金币不足弹窗
            this.showInsufficientFunds('赛车修理', 50);
        }
    }
    
    // 更新赛车属性显示
    updateCarStatsDisplay() {
        // 更新最大速度显示
        const maxSpeedElement = document.getElementById('statMaxSpeed');
        if (maxSpeedElement) {
            maxSpeedElement.textContent = this.car.maxSpeed;
        }
        
        // 更新汽车寿命显示（最大撞击次数）
        const lifeElement = document.getElementById('statLife');
        if (lifeElement) {
            lifeElement.textContent = this.car.maxHitCount;
        }
    }
    
    // 旧的单纯速度升级不再使用，保留以兼容
    
    upgradeInitSpeed() {
        const cost = 120 + this.initSpeedLevel * 80;
        if (this.coins >= cost) {
            this.coins -= cost;
            this.initSpeedLevel += 1;
            // 立即生效：如果游戏中且速度低于新初速，抬升
            const newInit = 1.0 + this.initSpeedLevel * 0.3;
            if (this.gameState === 'playing') {
                this.car.speed = Math.max(this.car.speed, newInit);
            }
            const sInit = document.getElementById('statInitSpeed');
            if (sInit) sInit.textContent = newInit.toFixed(1);
            document.getElementById('shopCoins').textContent = this.coins;
        }
    }
    
    upgradeAccel() {
        const cost = 150 + this.accelLevel * 90;
        if (this.coins >= cost) {
            this.coins -= cost;
            this.accelLevel += 1;
            const sAccel = document.getElementById('statAccel');
            if (sAccel) sAccel.textContent = (0.2 + this.accelLevel * 0.04).toFixed(2);
            document.getElementById('shopCoins').textContent = this.coins;
        }
    }

    buyOrUpgradeSpeedPart() {
        const cost = 30; // 固定30金币
        if (this.coins >= cost) {
            this.coins -= cost;
            this.speedPartLevel += 1;
            // 更新赛车最大速度：初始14 + 配件等级 * 2
            this.car.maxSpeed = 14 + this.speedPartLevel * 2;
            
            // 显示购买成功弹窗
            this.showPurchaseSuccess(`加速配件 Lv.${this.speedPartLevel}`, cost);
            
            // 更新商店显示
            document.getElementById('shopCoins').textContent = this.coins;
            const sPart = document.getElementById('statSpeedPart');
            if (sPart) sPart.textContent = this.speedPartLevel;
            
            // 更新赛车属性显示
            this.updateCarStatsDisplay();
        } else {
            // 显示金币不足弹窗
            this.showInsufficientFunds(`加速配件 Lv.${this.speedPartLevel + 1}`, cost);
        }
    }

    buyOrUpgradeArmorPart() {
        const cost = 30; // 固定30金币
        if (this.coins >= cost) {
            this.coins -= cost;
            this.armorPartLevel += 1;
            // 更新赛车最大碰撞次数：初始10 + 配件等级 * 1
            this.car.maxHitCount = 10 + this.armorPartLevel;
            
            // 显示购买成功弹窗
            this.showPurchaseSuccess(`防撞配件 Lv.${this.armorPartLevel}`, cost);
            
            // 更新商店显示
            document.getElementById('shopCoins').textContent = this.coins;
            const aPart = document.getElementById('statArmorPart');
            if (aPart) aPart.textContent = this.armorPartLevel;
            
            // 更新赛车属性显示
            this.updateCarStatsDisplay();
        } else {
            // 显示金币不足弹窗
            this.showInsufficientFunds(`防撞配件 Lv.${this.armorPartLevel + 1}`, cost);
        }
    }
    
    upgradeHealth() {
        if (this.coins >= 80) {
            this.coins -= 80;
            this.car.maxHealth += 20;
            this.car.health += 20;
            document.getElementById('shopCoins').textContent = this.coins;
        }
    }
    
    render() {
        // 清空画布
        this.ctx.fillStyle = '#2a2a2a';
        this.ctx.fillRect(0, 0, this.width, this.height);
        // 轻微相机抖动
        this.ctx.save();
        if (this.shakeTimeMs > 0) {
            const s = this.shakeIntensity * (this.shakeTimeMs / 150);
            const dx = (Math.random() - 0.5) * 2 * s;
            const dy = (Math.random() - 0.5) * 2 * s;
            this.ctx.translate(dx, dy);
        }
        
        // 绘制赛道
        this.renderTrack();
        
        // 绘制金币 - 金币在世界坐标中静止，显示在赛道上面
        this.coinsList.forEach(coin => {
            // 将世界坐标转换为屏幕坐标
            const screenY = coin.y - this.cameraY;
            if (screenY > -50 && screenY < this.height + 50) {
                coin.render(this.ctx, coin.x, screenY, this);
            }
        });
        
        // 绘制障碍物 - 障碍物在世界坐标中静止，显示在赛道上面
        this.obstacles.forEach(obstacle => {
            // 将世界坐标转换为屏幕坐标
            const screenY = obstacle.y - this.cameraY;
            if (screenY > -50 && screenY < this.height + 50) {
                obstacle.render(this.ctx, obstacle.x, screenY, this);
            }
        });
        
        // 绘制粒子效果 - 粒子跟随相机移动
        this.particles.forEach(particle => {
            const screenY = particle.y - this.cameraY;
            if (screenY > -50 && screenY < this.height + 50) {
                particle.render(this.ctx, particle.x, screenY);
            }
        });
        
        // 绘制AI赛车（确保全程可见）
        this.aiCars.forEach(aiCar => {
            const screenY = aiCar.y - this.cameraY;
            // 大幅扩大渲染范围，确保AI小车始终可见
            if (screenY > -200 && screenY < this.height + 200) {
                aiCar.render(this.ctx, aiCar.x, screenY, this);
            }
        });
        
        // 绘制赛车（车内驾驶位视角）
        const carScreenY = this.car.y - this.cameraY;
        this.car.render(this.ctx, this.car.x, carScreenY, this);
        
        // 绘制倒计时
        if (this.gameState === 'countdown' && this.countdown > 0) {
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            this.ctx.fillStyle = '#FF0000';
            this.ctx.font = 'bold 120px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(this.countdown.toString(), this.width / 2, this.height / 2 + 40);
            
            // 绘制"准备开始"文字
            this.ctx.fillStyle = '#FFFFFF';
            this.ctx.font = 'bold 32px Arial';
            this.ctx.fillText('准备开始', this.width / 2, this.height / 2 - 60);
        }

        // 绘制暂停界面
        if (this.gameState === 'paused') {
            this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            this.ctx.fillStyle = 'white';
            this.ctx.font = '48px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('游戏暂停', this.width / 2, this.height / 2);
        }
        
        // 绘制开始界面
        if (this.gameState === 'menu') {
            this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
            this.ctx.fillRect(0, 0, this.width, this.height);
            this.ctx.fillStyle = 'white';
            this.ctx.font = '36px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('赛车跑酷游戏', this.width / 2, this.height / 2 - 50);
            this.ctx.font = '24px Arial';
            this.ctx.fillText('点击"开始游戏"开始', this.width / 2, this.height / 2 + 20);
        }
        
        this.ctx.restore();
        
        // 购买弹窗通过HTML元素显示，不需要Canvas绘制
    }
    
    renderTrack() {
        // 使用background.png中的赛道
        this.renderParallaxBackground();
        
        // 进度条
        const progress = Math.min(Math.abs(this.car.y) / this.trackLength, 1);
        this.ctx.fillStyle = '#4CAF50';
        this.ctx.fillRect(20, 20, (this.width - 40) * progress, 15);
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(20, 20, this.width - 40, 15);
    }
    
    // 视差背景渲染
    renderParallaxBackground() {
        if (!this.images.background) {
            // 如果背景图片未加载，使用渐变背景
            const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
            gradient.addColorStop(0, '#1a1a2e');
            gradient.addColorStop(0.5, '#16213e');
            gradient.addColorStop(1, '#0f3460');
            this.ctx.fillStyle = gradient;
            this.ctx.fillRect(0, 0, this.width, this.height);
            
            // 添加一些道路标线
            this.ctx.strokeStyle = '#444';
            this.ctx.lineWidth = 2;
            for (let i = 0; i < 5; i++) {
                const y = (this.height / 5) * i;
                this.ctx.beginPath();
                this.ctx.moveTo(this.width * 0.2, y);
                this.ctx.lineTo(this.width * 0.8, y);
                this.ctx.stroke();
            }
            return;
        }
        
        const bg = this.images.background;
        const bgWidth = bg.width;
        const bgHeight = bg.height;
        
        // 计算背景滚动偏移 - 确保无缝拼接
        const scrollSpeed = 1.0;
        const offsetY = (this.cameraY * scrollSpeed) % bgHeight;
        
        // 计算需要绘制的范围，确保完全覆盖屏幕
        const screenTop = 0;
        const screenBottom = this.height;
        
        // 计算第一个背景图片的Y位置，确保无缝拼接
        const firstBgY = Math.floor(screenTop / bgHeight) * bgHeight - offsetY;
        
        // 计算需要绘制的背景图片数量，确保完全覆盖
        const bgCount = Math.ceil((screenBottom - firstBgY) / bgHeight) + 3; // 多绘制3个确保覆盖
        
        // 绘制背景图片，确保无缝拼接
        for (let i = 0; i < bgCount; i++) {
            const y = firstBgY + i * bgHeight;
            // 确保图片完全覆盖屏幕宽度和高度
            this.ctx.drawImage(bg, 0, y, this.width, bgHeight);
        }
        
        // 添加额外的安全检查，确保没有黑场
        if (firstBgY > screenTop) {
            // 如果上方有空白，再绘制一个背景
            this.ctx.drawImage(bg, 0, firstBgY - bgHeight, this.width, bgHeight);
        }
        
        if (firstBgY + bgCount * bgHeight < screenBottom) {
            // 如果下方有空白，再绘制一个背景
            this.ctx.drawImage(bg, 0, firstBgY + bgCount * bgHeight, this.width, bgHeight);
        }
    }

    drawSign(x, sy, text, align) {
        this.ctx.save();
        this.ctx.fillStyle = 'rgba(0,0,0,0.6)';
        const w = 90, h = 38;
        const px = align === 'right' ? x - w : x;
        const py = sy - h / 2;
        this.ctx.fillRect(px, py, w, h);
        this.ctx.strokeStyle = '#FFA500';
        this.ctx.strokeRect(px, py, w, h);
        this.ctx.fillStyle = '#fff';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
            this.ctx.fillText(lines[i], px + w / 2, py + 15 + i * 14);
        }
        this.ctx.restore();
    }

    // 根据世界坐标y，计算赛道中心x - 现在使用固定中心线
    getRoadCenterX(worldY) {
        // 使用固定中心线，因为赛道现在来自图片
        return this.width / 2;
    }

    
    // 检查AI与玩家碰撞（增强版）
    checkPlayerAICollisions(dt) {
        this.aiCars.forEach(aiCar => {
            if (this.car.collidesWith(aiCar)) {
                // 检查碰撞冷却时间
                const now = Date.now();
                const aiCollisionCooldownMs = 1000; // 1秒冷却时间
                if (now - this.lastImpactAt > aiCollisionCooldownMs) {
                    this.lastImpactAt = now;
                    
                    // 双方都受到伤害（一次碰撞减一次寿命）
                    this.car.takeDamage(1);
                    aiCar.takeDamage(1);
                    
                    // 更新持久化数据
                    this.persistentHealth = this.car.health;
                    this.persistentHitCount = this.car.hitCount;
                    
                    // 碰撞效果：双方都被推开
                    const dx = this.car.x - aiCar.x;
                    const dy = this.car.y - aiCar.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    if (distance > 0) {
                        const pushForce = 6;
                        const pushX = (dx / distance) * pushForce;
                        const pushY = (dy / distance) * pushForce;
                        
                        // 玩家被推开
                        this.car.x += pushX;
                        this.car.y += pushY;
                        
                        // AI被推开
                        aiCar.x -= pushX;
                        aiCar.y -= pushY;
                    }
                    
                    // 双方都停下
                    this.car.speed = 0;
                    aiCar.speed = 0;
                    
                    // 相机震动
                    this.shakeTimeMs = 500;
                    this.shakeIntensity = 6;
                    
                    // 添加碰撞粒子效果
                    for (let i = 0; i < 10; i++) {
                        this.particles.push(new Particle(
                            (this.car.x + aiCar.x) / 2,
                            (this.car.y + aiCar.y) / 2,
                            '#FF0000',
                            4 + Math.random() * 4
                        ));
                    }
                }
            }
        });
    }
    
    // 检查AI小车之间的碰撞（4辆车优化）
    checkAIAICollisions(dt) {
        for (let i = 0; i < this.aiCars.length; i++) {
            for (let j = i + 1; j < this.aiCars.length; j++) {
                const aiCar1 = this.aiCars[i];
                const aiCar2 = this.aiCars[j];
                
                if (aiCar1.collidesWith(aiCar2)) {
                    // AI小车碰撞，双方都受到轻微伤害
                    aiCar1.takeDamage(5 * dt);
                    aiCar2.takeDamage(5 * dt);
                    
                    // 碰撞效果：双方都被推开
                    const dx = aiCar1.x - aiCar2.x;
                    const dy = aiCar1.y - aiCar2.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    if (distance > 0) {
                        const pushForce = 2.5; // 适中的推开力
                        const pushX = (dx / distance) * pushForce;
                        const pushY = (dy / distance) * pushForce;
                        
                        // AI1被推开
                        aiCar1.x += pushX;
                        aiCar1.y += pushY;
                        
                        // AI2被推开
                        aiCar2.x -= pushX;
                        aiCar2.y -= pushY;
                    }
                    
                    // 双方都轻微减速
                    aiCar1.speed *= 0.9;
                    aiCar2.speed *= 0.9;
                    
                    // 添加碰撞粒子效果
                    for (let k = 0; k < 6; k++) {
                        this.particles.push(new Particle(
                            (aiCar1.x + aiCar2.x) / 2,
                            (aiCar1.y + aiCar2.y) / 2,
                            '#FFA500',
                            2 + Math.random() * 2
                        ));
                    }
                }
            }
        }
    }
    
    // AI与玩家碰撞检测
    checkAICollisions(dt) {
        this.aiCars.forEach(aiCar => {
            if (this.car.collidesWith(aiCar)) {
                // 玩家与AI碰撞，双方都受伤
                this.car.takeDamage(15 * dt);
                aiCar.takeDamage(15 * dt);
                
                // 碰撞后退效果
                const dx = this.car.x - aiCar.x;
                const dy = this.car.y - aiCar.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance > 0) {
                    const pushForce = 8;
                    this.car.x += (dx / distance) * pushForce;
                    this.car.y += (dy / distance) * pushForce;
                    aiCar.x -= (dx / distance) * pushForce;
                    aiCar.y -= (dy / distance) * pushForce;
                }
                
                // 碰撞减速
                this.car.speed = Math.max(0.2, this.car.speed - 1.0);
                aiCar.speed = Math.max(0.2, aiCar.speed - 1.0);
                
                // 粒子效果
                this.createParticles((this.car.x + aiCar.x) / 2, (this.car.y + aiCar.y) / 2, '#FF6600');
            }
        });
    }
    
    gameLoop() {
        this.update();
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }
}

// 赛车类
class Car {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 80;
        this.height = 120;
        this.speed = 0;
        this.maxSpeed = 14;
        this.acceleration = 0.2; // 基础加速度
        this.friction = 0.05;
        this.health = 100;
        this.maxHealth = 100;
        this.color = '#4CAF50';
        
        // 碰撞次数系统
        this.hitCount = 0; // 当前碰撞次数
        this.maxHitCount = 10; // 最大碰撞次数
        
        // 碰撞冷却系统
        this.lastCollisionTime = 0; // 上次碰撞时间
        this.collisionCooldown = 1000; // 碰撞冷却时间（毫秒）
        this.isColliding = false; // 是否正在碰撞
    }
    
    update(keys, accelBonus = 0) {
        // 检查碰撞冷却时间
        const currentTime = Date.now();
        if (currentTime - this.lastCollisionTime > this.collisionCooldown) {
            this.isColliding = false;
        }
        
        // 如果正在碰撞冷却中，不能加速
        if (this.isColliding) {
            // 碰撞期间只能减速
            this.speed *= 0.8; // 快速减速
            this.speed = Math.max(0, this.speed);
        } else {
            // 正常控制：W加速，A左移，D右移
            if (keys['KeyW']) {
                this.speed += this.acceleration + accelBonus;
            } else {
                // 松开W键时减速
                this.speed -= this.friction * 2;
            }
            
            if (keys['KeyA']) {
                this.x -= 3;
            }
            if (keys['KeyD']) {
                this.x += 3;
            }
            
            // 限制速度
            this.speed = Math.max(0, Math.min(this.maxSpeed, this.speed));
            
            // 应用摩擦力
            this.speed *= (1 - this.friction);
            
            // 保持最小速度
            if (this.speed < 0.3) {
                this.speed = 0.3;
            }
        }
        
        // 赛车向前移动
        this.y -= this.speed;
    }
    
    takeDamage(damage) {
        const currentTime = Date.now();
        
        // 检查碰撞冷却时间
        if (currentTime - this.lastCollisionTime < this.collisionCooldown) {
            return; // 在冷却时间内，不处理碰撞
        }
        
        // 更新碰撞时间
        this.lastCollisionTime = currentTime;
        this.isColliding = true;
        
        // 碰撞次数系统：每次碰撞增加1次计数
        this.hitCount++;
        
        // 根据碰撞次数计算健康值显示
        const healthPercent = Math.max(0, (this.maxHitCount - this.hitCount) / this.maxHitCount);
        this.health = healthPercent * this.maxHealth;
        
        // 如果碰撞次数达到上限，汽车彻底坏掉
        if (this.hitCount >= this.maxHitCount) {
            this.health = 0;
        }
        
        // 碰撞后立即减速停下
        this.speed = 0;
    }
    
    collidesWith(obj) {
        return this.x < obj.x + obj.width &&
               this.x + this.width > obj.x &&
               this.y < obj.y + obj.height &&
               this.y + this.height > obj.y;
    }
    
    render(ctx, x, y, game) {
        ctx.save();
        ctx.translate(x + this.width / 2, y + this.height / 2);
        
        // 如果有car1图片，使用图片渲染
        if (game && game.images && game.images.car1) {
            const img = game.images.car1;
            ctx.drawImage(img, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            // 备用：绘制车内视角的仪表盘背景
            ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
            ctx.fillRect(-this.width / 2 - 20, -this.height / 2 - 20, this.width + 40, this.height + 40);
            
            // 绘制方向盘
            ctx.strokeStyle = '#666';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, -10, 15, 0, Math.PI * 2);
            ctx.stroke();
            
            // 绘制仪表盘
            ctx.fillStyle = '#333';
            ctx.fillRect(-this.width / 2 + 5, this.height / 2 - 15, this.width - 10, 10);
            
            // 绘制速度表
            ctx.fillStyle = '#00FF00';
            const speedPercent = Math.min(this.speed / this.maxSpeed, 1);
            ctx.fillRect(-this.width / 2 + 5, this.height / 2 - 15, (this.width - 10) * speedPercent, 10);
            
            // 绘制车灯
            ctx.fillStyle = '#FFFF00';
            ctx.fillRect(-this.width / 2 + 2, -this.height / 2 + 2, 6, 4);
            ctx.fillRect(this.width / 2 - 8, -this.height / 2 + 2, 6, 4);
            
            // 绘制速度线（车内视角效果）
            if (this.speed > 1.5) {
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 2;
                for (let i = 0; i < Math.min(8, Math.floor(this.speed * 2)); i++) {
                    ctx.beginPath();
                    const startX = -this.width / 2 - 15 - i * 8;
                    const startY = -this.height / 2 + 15 + i * 6;
                    ctx.moveTo(startX, startY);
                    ctx.lineTo(startX - 15, startY);
                    ctx.stroke();
                }
            }
            
            // 绘制车内视角的边框
            ctx.strokeStyle = '#444';
            ctx.lineWidth = 2;
            ctx.strokeRect(-this.width / 2 - 20, -this.height / 2 - 20, this.width + 40, this.height + 40);
        }
        
        ctx.restore();
    }
}

// 金币类
class Coin {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 20;
        this.rotation = 0;
        this.value = 10;
    }
    
    render(ctx, x, y, game) {
        ctx.save();
        ctx.translate(x + this.width / 2, y + this.height / 2);
        ctx.rotate(this.rotation);
        
        // 如果有coin图片，使用图片渲染
        if (game && game.images && game.images.coin) {
            const img = game.images.coin;
            ctx.drawImage(img, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            // 备用：绘制金币
            ctx.fillStyle = '#FFD700';
            ctx.beginPath();
            ctx.arc(0, 0, this.width / 2, 0, Math.PI * 2);
            ctx.fill();
            
            // 绘制金币中心
            ctx.fillStyle = '#FFA500';
            ctx.beginPath();
            ctx.arc(0, 0, this.width / 3, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
        
        this.rotation += 0.1;
    }
}

// 加速器类
class Booster {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 30;
        this.height = 40;
        this.rotation = 0;
        this.pulseScale = 1.0;
        this.pulseDirection = 1;
        this.color = '#FF6B35';
        this.glowColor = '#FFD700';
    }
    
    render(ctx, x, y, game) {
        ctx.save();
        ctx.translate(x + this.width / 2, y + this.height / 2);
        ctx.rotate(this.rotation);
        
        // 脉冲效果
        const scale = this.pulseScale;
        ctx.scale(scale, scale);
        
        // 绘制火箭主体
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2);
        ctx.lineTo(-this.width / 4, this.height / 4);
        ctx.lineTo(-this.width / 6, this.height / 2);
        ctx.lineTo(this.width / 6, this.height / 2);
        ctx.lineTo(this.width / 4, this.height / 4);
        ctx.closePath();
        ctx.fill();
        
        // 绘制火箭头部
        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2);
        ctx.lineTo(-this.width / 6, -this.height / 4);
        ctx.lineTo(0, -this.height / 6);
        ctx.lineTo(this.width / 6, -this.height / 4);
        ctx.closePath();
        ctx.fill();
        
        // 绘制火焰效果
        ctx.fillStyle = '#FF4500';
        ctx.beginPath();
        ctx.moveTo(-this.width / 6, this.height / 2);
        ctx.lineTo(-this.width / 8, this.height / 2 + 8);
        ctx.lineTo(0, this.height / 2 + 12);
        ctx.lineTo(this.width / 8, this.height / 2 + 8);
        ctx.lineTo(this.width / 6, this.height / 2);
        ctx.closePath();
        ctx.fill();
        
        // 绘制发光效果
        ctx.strokeStyle = this.glowColor;
        ctx.lineWidth = 2;
        ctx.shadowColor = this.glowColor;
        ctx.shadowBlur = 10;
        ctx.stroke();
        
        ctx.restore();
        
        // 更新动画
        this.rotation += 0.05;
        this.pulseScale += this.pulseDirection * 0.02;
        if (this.pulseScale >= 1.2) {
            this.pulseScale = 1.2;
            this.pulseDirection = -1;
        } else if (this.pulseScale <= 0.8) {
            this.pulseScale = 0.8;
            this.pulseDirection = 1;
        }
    }
}

// 障碍物类
class Obstacle {
    constructor(x, y, type = 'block') {
        this.x = x;
        this.y = y;
        this.type = type;
        // 根据类型设置大小和每秒伤害
        if (type === 'cone') {
            this.width = 24; this.height = 24; this.damagePerSecond = 10; this.slowPerSecond = 2.5; this.color = '#FF8844';
        } else if (type === 'barrel') {
            this.width = 34; this.height = 40; this.damagePerSecond = 16; this.slowPerSecond = 3.0; this.color = '#BB4422';
        } else if (type === 'oil') {
            // 油污：不掉血，强减速，颜色深
            this.width = 50; this.height = 30; this.damagePerSecond = 0; this.slowPerSecond = 5.0; this.color = '#222222';
        } else { // block
            this.width = 40; this.height = 40; this.damagePerSecond = 22; this.slowPerSecond = 3.5; this.color = '#FF4444';
        }
    }
    
    render(ctx, x, y, game) {
        // 如果有box图片，使用图片渲染
        if (game && game.images && game.images.box) {
            const img = game.images.box;
            ctx.drawImage(img, x, y, this.width, this.height);
        } else {
            // 备用：使用颜色渲染
            ctx.fillStyle = this.color;
            if (this.type === 'cone') {
                ctx.beginPath();
                ctx.moveTo(x + this.width / 2, y);
                ctx.lineTo(x + this.width, y + this.height);
                ctx.lineTo(x, y + this.height);
                ctx.closePath();
                ctx.fill();
            } else if (this.type === 'barrel') {
                ctx.fillRect(x, y + 6, this.width, this.height - 12);
                ctx.fillStyle = '#772211';
                ctx.fillRect(x, y, this.width, 6);
                ctx.fillRect(x, y + this.height - 6, this.width, 6);
            } else {
                ctx.fillRect(x, y, this.width, this.height);
            }
        }
    }
}

// 粒子效果类
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.color = color;
        this.life = 1.0;
        this.decay = 0.02;
        this.size = Math.random() * 4 + 2;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.vy += 0.1; // 重力
    }
    
    render(ctx, x, y) {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(x, y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// AI赛车类
class AICar {
    constructor(x, y, id) {
        this.x = x;
        this.y = y;
        this.width = 80;
        this.height = 120;
        this.speed = 0; // 初始静止，等待倒计时结束
        // AI小车速度设置为与玩家竞争级别（玩家基础速度5，AI达到4.5-5.5）
        this.maxSpeed = 4.5 + (id % 4) * 0.25 + Math.random() * 0.3; // 4.5-5.5之间，平均5.0
        this.acceleration = 0.18 + (id % 3) * 0.05 + Math.random() * 0.04; // 大幅提高加速度
        this.friction = 0.012 + (id % 2) * 0.003; // 降低摩擦力，让AI更快
        this.health = 100;
        this.maxHealth = 100;
        this.id = id;
        this.color = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4'][id % 4];
        
        // AI行为参数 - 每辆车都有不同的行为特征
        this.targetX = x;
        this.avoidanceRadius = 120 + id * 20; // 每辆车不同的避让范围（放大两倍）
        this.coinDetectionRadius = 240 + id * 40; // 每辆车不同的金币检测范围（放大两倍）
        this.obstacleDetectionRadius = 200 + id * 30; // 每辆车不同的障碍物检测范围（放大两倍）
        this.competitionRadius = 500 + id * 100; // 每辆车不同的竞争范围（放大两倍）
        this.lastCoinTarget = null;
        this.coinTargetTime = 0;
        
        // 每辆车的独特行为特征 - 增强竞争性
        this.aggressiveness = 0.5 + (id % 3) * 0.3; // 提高攻击性 0.5-1.1
        this.cautiousness = 0.2 + (id % 2) * 0.2; // 降低谨慎程度 0.2-0.4
        this.speedPreference = 0.85 + (id % 4) * 0.1; // 提高速度偏好 0.85-1.15
        this.competitiveness = 0.6 + (id % 4) * 0.2; // 新增竞争性特征
    }
    
    update(playerCar, coinsList, obstacles, getRoadCenterX, allAICars = []) {
        // 如果速度为0，给AI一个竞争性的初始速度
        if (this.speed === 0) {
            this.speed = 3.0 + Math.random() * 1.5; // 大幅提高AI初始速度
        }
        
        // AI决策（包含速度控制）
        this.makeDecision(playerCar, coinsList, obstacles, getRoadCenterX, allAICars);
        
        // 应用移动（向上移动）
        this.x = this.targetX;
        this.y -= this.speed;
    }
    
    makeDecision(playerCar, coinsList, obstacles, getRoadCenterX, allAICars = []) {
        const roadCenter = this.width / 2; // 固定中心线
        const roadLeft = 100; // 固定左边界
        const roadRight = this.width - 100; // 固定右边界
        
        // 1. 寻找最近的金币
        let nearestCoin = null;
        let nearestDistance = Infinity;
        
        coinsList.forEach(coin => {
            const distance = Math.sqrt((coin.x - this.x) ** 2 + (coin.y - this.y) ** 2);
            if (distance < this.coinDetectionRadius && distance < nearestDistance) {
                nearestCoin = coin;
                nearestDistance = distance;
            }
        });
        
        // 2. 检测障碍物和其他AI小车
        let obstacleAhead = false;
        let obstacleLeft = false;
        let obstacleRight = false;
        let obstacleDistance = Infinity;
        
        // 检测赛道障碍物
        obstacles.forEach(obstacle => {
            const distance = Math.sqrt((obstacle.x - this.x) ** 2 + (obstacle.y - this.y) ** 2);
            if (distance < this.obstacleDetectionRadius) {
                const dx = obstacle.x - this.x;
                const dy = obstacle.y - this.y;
                
                if (Math.abs(dy) < 60) { // 水平方向（放大两倍）
                    if (dx > 0) obstacleRight = true;
                    else obstacleLeft = true;
                } else if (dy > 0) { // 前方
                    obstacleAhead = true;
                    obstacleDistance = Math.min(obstacleDistance, distance);
                }
            }
        });
        
        // 检测其他AI小车
        let aiCarAhead = false;
        let aiCarLeft = false;
        let aiCarRight = false;
        let aiCarDistance = Infinity;
        
        allAICars.forEach(otherAI => {
            if (otherAI !== this) { // 不检测自己
                const distance = Math.sqrt((otherAI.x - this.x) ** 2 + (otherAI.y - this.y) ** 2);
                if (distance < 200) { // AI小车检测范围（4辆车时增加范围，放大两倍）
                    const dx = otherAI.x - this.x;
                    const dy = otherAI.y - this.y;
                    
                    if (Math.abs(dy) < 100) { // 水平方向（放大两倍）
                        if (dx > 0) aiCarRight = true;
                        else aiCarLeft = true;
                    } else if (dy > 0) { // 前方
                        aiCarAhead = true;
                        aiCarDistance = Math.min(aiCarDistance, distance);
                    }
                }
            }
        });
        
        // 3. 检测玩家位置
        const playerDistance = Math.sqrt((playerCar.x - this.x) ** 2 + (playerCar.y - this.y) ** 2);
        const avoidPlayer = playerDistance < this.avoidanceRadius;
        
        // 4. 速度控制决策（独立路线模式）
        const playerAhead = playerCar.y < this.y; // 玩家是否在前方（向上移动时）
        const distanceToPlayer = Math.abs(playerCar.y - this.y);
        
        // AI有自己的速度节奏，每辆车都有不同的速度特征
        const speedVariation = this.speedPreference; // 使用每辆车独特的速度偏好
        const baseSpeed = this.maxSpeed * speedVariation; // 每辆车不同的基础速度
        const randomFactor = 0.6 + Math.random() * 0.3; // 提高随机因子，让AI更积极
        
        if (obstacleAhead && obstacleDistance < 60) {
            // 前方有障碍物，减速
            this.speed = Math.max(0.5, this.speed - this.acceleration * 0.5);
        } else if (nearestCoin && nearestDistance < 300) {
            // 有金币且距离较近，积极加速收集（增强竞争性）
            const coinBoost = 1.2 + this.competitiveness * 0.5; // 根据竞争性调整金币收集积极性
            this.speed += this.acceleration * coinBoost;
        } else if (avoidPlayer) {
            // 避开玩家时根据谨慎程度调整速度
            const cautiousSpeed = this.maxSpeed * (0.3 + this.cautiousness * 0.4);
            this.speed = Math.max(0.6, Math.min(cautiousSpeed, this.speed));
        } else {
            // 正常情况，根据攻击性和竞争性调整，让AI更积极地使用最大速度
            const targetSpeed = baseSpeed * randomFactor * (0.95 + this.aggressiveness * 0.15 + this.competitiveness * 0.1);
            if (this.speed < targetSpeed) {
                this.speed += this.acceleration * (0.6 + this.aggressiveness * 0.4 + this.competitiveness * 0.3); // 大幅提高加速
            } else if (this.speed > targetSpeed) {
                this.speed -= this.acceleration * (0.02 + this.cautiousness * 0.05); // 大幅减少减速
            }
        }
        
        // 限制速度
        this.speed = Math.min(this.maxSpeed, this.speed);
        this.speed *= (1 - this.friction);
        
        // 保持合理的最小速度
        if (this.speed < 0.5) {
            this.speed = 0.5;
        }
        
        // 确保AI速度不会过快
        if (this.speed > this.maxSpeed * 1.1) {
            this.speed = this.maxSpeed * 1.1;
        }
        
        // 5. 位置控制决策（独立路线模式）
        let targetX = this.x;
        
        // AI有自己的路线偏好，每辆车都有独特的轨迹
        const lanePreference = (this.id % 3) - 1; // -1, 0, 1 对应左、中、右车道偏好
        const preferredX = roadCenter + lanePreference * 300; // 偏好车道位置（增加间距，放大两倍）
        
        // 为每辆AI添加独特的轨迹偏移，防止都在一条线上行驶
        const timeOffset = Date.now() * 0.001 + this.id * 1.2; // 每辆车不同的时间偏移
        const baseOffset = (this.id % 5 - 2) * 120; // 基础偏移，让AI分散在不同位置（放大两倍）
        const trajectoryOffset = Math.sin(timeOffset) * 100 + Math.cos(timeOffset * 0.6) * 60 + baseOffset; // 复合轨迹+基础偏移（放大两倍）
        const finalPreferredX = preferredX + trajectoryOffset;
        
        if (nearestCoin && !obstacleAhead && !aiCarAhead) {
            // 有金币且前方无障碍物和AI小车，积极收集
            const coinDirection = nearestCoin.x - this.x;
            const coinDistance = Math.abs(coinDirection);
            if (coinDistance > 40) {
                // 根据竞争性和距离调整移动幅度
                const moveIntensity = 4 + this.competitiveness * 6 + (300 - coinDistance) / 50;
                targetX += Math.sign(coinDirection) * Math.min(moveIntensity, 16); // 增加移动幅度（放大两倍）
            }
        } else if (aiCarAhead || aiCarLeft || aiCarRight) {
            // 有AI小车，优先避让
            if (aiCarLeft && !aiCarRight) {
                targetX += 8; // 向右避让（放大两倍）
            } else if (aiCarRight && !aiCarLeft) {
                targetX -= 8; // 向左避让（放大两倍）
            } else if (aiCarAhead) {
                // 前方有AI小车，选择较少AI的一侧
                targetX += Math.random() > 0.5 ? 6 : -6;
            }
        } else if (obstacleAhead || obstacleLeft || obstacleRight) {
            // 有障碍物，躲避
            if (obstacleLeft && !obstacleRight) {
                targetX += 8; // 向右躲避（放大两倍）
            } else if (obstacleRight && !obstacleLeft) {
                targetX -= 8; // 向左躲避（放大两倍）
            } else if (obstacleAhead) {
                // 前方有障碍，选择较少障碍的一侧
                targetX += Math.random() > 0.5 ? 6 : -6;
            }
        } else if (avoidPlayer) {
            // 与玩家竞争，根据竞争性决定行为
            const playerDirection = playerCar.x - this.x;
            const playerDistance = Math.abs(playerDirection);
            
            if (this.competitiveness > 0.8) {
                // 高竞争性AI：尝试超越玩家
                if (playerDistance > 60) {
                    targetX += Math.sign(playerDirection) * 2; // 轻微靠近玩家（放大两倍）
                }
            } else if (this.competitiveness > 0.5) {
                // 中等竞争性AI：保持距离但不过度避让
                if (playerDistance > 100) {
                    targetX -= Math.sign(playerDirection) * 2; // 轻微避让（放大两倍）
                }
            } else {
                // 低竞争性AI：正常避让
                if (playerDistance > 80) {
                    targetX -= Math.sign(playerDirection) * 4; // 正常避让（放大两倍）
                }
            }
        } else {
            // 跟随自己的偏好车道，使用独特的轨迹
            const centerOffset = finalPreferredX - this.x;
            const randomOffset = (Math.random() - 0.5) * 12; // 增加随机性（放大两倍）
            targetX += centerOffset * 0.2 + randomOffset; // 向偏好车道移动，使用轨迹偏移
        }
        
        // 限制在赛道内
        this.targetX = Math.max(roadLeft + 60, Math.min(roadRight - 60, targetX));
    }
    
    takeDamage(damage) {
        this.health -= damage;
        this.health = Math.max(0, this.health);
    }
    
    collidesWith(obj) {
        return this.x < obj.x + obj.width &&
               this.x + this.width > obj.x &&
               this.y < obj.y + obj.height &&
               this.y + this.height > obj.y;
    }
    
    render(ctx, x, y, game) {
        ctx.save();
        ctx.translate(x + this.width / 2, y + this.height / 2);
        
        // 根据AI ID选择对应的汽车图片
        const carImages = ['car2', 'car3', 'car4', 'car5'];
        const carImageKey = carImages[this.id % carImages.length];
        
        // 如果有对应的汽车图片，使用图片渲染
        if (game && game.images && game.images[carImageKey]) {
            const img = game.images[carImageKey];
            ctx.drawImage(img, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            // 备用：绘制AI赛车主体（更明显的效果）
            ctx.fillStyle = this.color;
            ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
            
            // 绘制边框（让AI更明显）
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 3;
            ctx.strokeRect(-this.width / 2, -this.height / 2, this.width, this.height);
            
            // 绘制AI赛车细节
            ctx.fillStyle = '#333';
            ctx.fillRect(-this.width / 2 + 5, -this.height / 2 + 5, this.width - 10, this.height - 10);
            
            // 绘制AI标识（更大更明显）
            ctx.fillStyle = 'white';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('AI', 0, 5);
            
            // 绘制速度线（更明显）
            if (this.speed > 1.0) {
                ctx.strokeStyle = '#FFFF00';
                ctx.lineWidth = 3;
                for (let i = 0; i < Math.min(6, Math.floor(this.speed * 1.5)); i++) {
                    ctx.beginPath();
                    ctx.moveTo(-this.width / 2 - 15 - i * 8, -this.height / 2 + 15 + i * 6);
                    ctx.lineTo(-this.width / 2 - 25 - i * 8, -this.height / 2 + 15 + i * 6);
                    ctx.stroke();
                }
            }
        }
        
        ctx.restore();
    }
}

// 启动游戏
window.addEventListener('load', () => {
    new RacingGame();
});