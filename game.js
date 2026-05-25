class LightningSimulator {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.setupCanvas();
        
        this.clouds = [];
        this.charges = [];
        this.targets = [];
        this.lightning = null;
        this.upwardLeader = null;
        this.connected = false;
        this.mainStroke = null;
        this.animating = false;
        
        this.score = 0;
        this.complexity = 0;
        this.accuracy = 0;
        
        this.lightningHistory = [];
        
        this.initClouds();
        this.initCharges();
        this.initTargets();
        
        this.setupEvents();
        this.gameLoop();
    }
    
    setupCanvas() {
        this.canvas.width = 900;
        this.canvas.height = 600;
        this.groundY = this.canvas.height - 80;
    }
    
    setupEvents() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        document.getElementById('resetBtn').addEventListener('click', () => this.resetGame());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveRecord());
        document.getElementById('historyBtn').addEventListener('click', () => this.showHistory());
        document.querySelector('.close').addEventListener('click', () => this.hideHistory());
    }
    
    initClouds() {
        this.clouds = [];
        const cloudCount = 5;
        for (let i = 0; i < cloudCount; i++) {
            this.clouds.push({
                x: 100 + i * 180 + Math.random() * 50,
                y: 60 + Math.random() * 40,
                width: 200 + Math.random() * 100,
                height: 100 + Math.random() * 50,
                opacity: 0.6 + Math.random() * 0.3
            });
        }
    }
    
    initCharges() {
        this.charges = [];
        for (let i = 0; i < 20; i++) {
            const cloud = this.clouds[Math.floor(Math.random() * this.clouds.length)];
            this.charges.push({
                x: cloud.x - cloud.width/4 + Math.random() * cloud.width/2,
                y: cloud.y - cloud.height/4 + Math.random() * cloud.height/2,
                type: Math.random() > 0.3 ? 'negative' : 'positive',
                size: 8 + Math.random() * 6,
                pulse: Math.random() * Math.PI * 2
            });
        }
    }
    
    initTargets() {
        this.targets = [];
        const targetPositions = [
            { x: 150, type: '塔', height: 60 },
            { x: 350, type: '树', height: 40 },
            { x: 550, type: '建筑', height: 70 },
            { x: 750, type: '树', height: 45 }
        ];
        
        targetPositions.forEach(pos => {
            this.targets.push({
                x: pos.x,
                y: this.groundY - pos.height,
                height: pos.height,
                type: pos.type,
                hit: false
            });
        });
    }
    
    handleClick(e) {
        if (this.animating) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const cloudArea = this.isInCloudArea(x, y);
        if (cloudArea) {
            this.triggerLightning(x, y);
        }
    }
    
    isInCloudArea(x, y) {
        for (const cloud of this.clouds) {
            if (y < cloud.y + cloud.height/2 && y > cloud.y - cloud.height/2) {
                if (x > cloud.x - cloud.width/2 && x < cloud.x + cloud.width/2) {
                    return true;
                }
            }
        }
        return y < 200;
    }
    
    seededRandom(seed) {
        const x = Math.sin(seed) * 10000;
        return x - Math.floor(x);
    }
    
    triggerLightning(startX, startY) {
        this.animating = true;
        this.connected = false;
        
        const timeSeed = Date.now();
        const randomSeed = this.seededRandom(timeSeed);
        const maxDepthVariation = Math.floor(randomSeed * 6) + 12;
        const branchProbVariation = 0.25 + randomSeed * 0.2;
        
        this.lightning = {
            segments: [{
                x: startX + (this.seededRandom(timeSeed + 1) - 0.5) * 30,
                y: Math.min(startY + 30, 150),
                parent: null,
                level: 0,
                opacity: 1,
                timestamp: 0
            }],
            activeSegments: [0],
            startX: startX,
            startY: Math.min(startY + 30, 150),
            maxDepth: maxDepthVariation,
            branchProbability: branchProbVariation,
            seed: timeSeed,
            startTime: Date.now(),
            segmentTimestamps: [0]
        };
        
        this.upwardLeader = {
            segments: [],
            activeSegments: [],
            targetX: startX,
            growing: true,
            seed: timeSeed + 1000
        };
        
        this.targets.forEach(t => t.hit = false);
    }
    
    updateLightning() {
        if (!this.lightning || this.connected) return;
        
        const newSegments = [];
        const activeSegments = [...this.lightning.activeSegments];
        this.lightning.activeSegments = [];
        const currentTime = Date.now() - this.lightning.startTime;
        
        for (const segIndex of activeSegments) {
            const segment = this.lightning.segments[segIndex];
            if (segment.level >= this.lightning.maxDepth) continue;
            if (segment.y >= this.groundY - 20) continue;
            
            const segSeed = this.lightning.seed + segIndex * 137;
            const stepLength = 15 + this.seededRandom(segSeed) * 25;
            const angleOffset = (this.seededRandom(segSeed + 1) - 0.5) * 1.2 
                              + (Math.random() - 0.5) * 0.4;
            const baseAngle = Math.PI / 2;
            
            const newX = segment.x + Math.cos(baseAngle + angleOffset) * stepLength;
            const newY = segment.y + Math.sin(baseAngle + angleOffset) * stepLength;
            
            const newSegIndex = this.lightning.segments.length;
            newSegments.push({
                x: Math.max(50, Math.min(this.canvas.width - 50, newX)),
                y: newY,
                parent: segIndex,
                level: segment.level + 1,
                opacity: 1,
                timestamp: currentTime
            });
            
            this.lightning.activeSegments.push(newSegIndex);
            
            const branchChance = this.seededRandom(segSeed + 2) * 0.2 + this.lightning.branchProbability;
            if (Math.random() < branchChance && segment.level < 8) {
                const branchSeed = segSeed + 100;
                const branchAngle = angleOffset + (this.seededRandom(branchSeed) > 0.5 ? 0.8 : -0.8) 
                                  + (Math.random() - 0.5) * 0.3;
                const branchX = segment.x + Math.cos(baseAngle + branchAngle) * stepLength * 0.7;
                const branchY = segment.y + Math.sin(baseAngle + branchAngle) * stepLength * 0.7;
                
                newSegments.push({
                    x: Math.max(50, Math.min(this.canvas.width - 50, branchX)),
                    y: branchY,
                    parent: segIndex,
                    level: segment.level + 1,
                    opacity: 0.7,
                    timestamp: currentTime
                });
                this.lightning.activeSegments.push(this.lightning.segments.length + newSegments.length - 1);
            }
            
            for (const target of this.targets) {
                const dist = Math.hypot(newX - target.x, newY - target.y);
                if (dist < 50) {
                    this.initUpwardLeader(target.x, target.y);
                }
            }
        }
        
        this.lightning.segments.push(...newSegments);
        
        if (this.lightning.activeSegments.length === 0) {
            this.checkConnection();
        }
    }
    
    initUpwardLeader(targetX, targetY) {
        if (this.upwardLeader.segments.length > 0) return;
        
        const startTime = this.lightning ? Date.now() - this.lightning.startTime : 0;
        
        this.upwardLeader = {
            segments: [{
                x: targetX,
                y: targetY,
                parent: null,
                timestamp: startTime
            }],
            activeSegments: [0],
            growing: true,
            startTime: startTime
        };
    }
    
    updateUpwardLeader() {
        if (!this.upwardLeader || !this.upwardLeader.growing || this.connected) return;
        if (this.upwardLeader.activeSegments.length === 0) return;
        
        if (!this.lightning || this.lightning.segments.length < 10) return;
        
        const lowestSeg = this.lightning.segments.reduce((lowest, seg) => 
            seg.y > lowest.y ? seg : lowest, this.lightning.segments[0]);
        
        const newSegments = [];
        const activeSegments = [...this.upwardLeader.activeSegments];
        this.upwardLeader.activeSegments = [];
        const currentTime = this.lightning ? Date.now() - this.lightning.startTime : 0;
        
        for (const segIndex of activeSegments) {
            const segment = this.upwardLeader.segments[segIndex];
            
            const segSeed = this.upwardLeader.seed + segIndex * 97;
            const stepLength = 20 + this.seededRandom(segSeed) * 15;
            const angleToTarget = Math.atan2(lowestSeg.y - segment.y, lowestSeg.x - segment.x);
            const angleOffset = (this.seededRandom(segSeed + 1) - 0.5) * 0.5
                              + (Math.random() - 0.5) * 0.3;
            
            const newX = segment.x + Math.cos(angleToTarget + angleOffset) * stepLength;
            const newY = segment.y + Math.sin(angleToTarget + angleOffset) * stepLength;
            
            const newSegIndex = this.upwardLeader.segments.length;
            newSegments.push({
                x: newX,
                y: newY,
                parent: segIndex,
                timestamp: currentTime
            });
            
            this.upwardLeader.activeSegments.push(newSegIndex);
            
            const dist = Math.hypot(newX - lowestSeg.x, newY - lowestSeg.y);
            if (dist < 40) {
                this.connectLeaders(newSegIndex, lowestSeg);
                return;
            }
        }
        
        this.upwardLeader.segments.push(...newSegments);
    }
    
    connectLeaders(upwardIndex, downwardIndex) {
        this.connected = true;
        this.upwardLeader.growing = false;
        
        const upwardSeg = this.upwardLeader.segments[upwardIndex];
        const downwardSeg = this.lightning.segments[downwardIndex];
        
        const segmentCount = this.lightning.segments.length;
        const baseProgressSpeed = 0.15;
        const speedAdjustment = Math.min(segmentCount / 20, 3);
        const progressSpeed = baseProgressSpeed * speedAdjustment;
        
        this.mainStroke = {
            startX: this.lightning.startX,
            startY: this.lightning.startY,
            endX: upwardSeg.x,
            endY: upwardSeg.y,
            progress: 0,
            brightness: 0,
            progressSpeed: progressSpeed,
            brightnessSpeed: 0.1 * speedAdjustment,
            connectTime: Date.now() - this.lightning.startTime
        };
        
        this.calculateScore();
    }
    
    calculateScore() {
        const branchCount = this.lightning.segments.length;
        const levels = Math.max(...this.lightning.segments.map(s => s.level));
        
        this.complexity = Math.floor(branchCount * 2 + levels * 5);
        
        let nearestTarget = null;
        let minDist = Infinity;
        for (const target of this.targets) {
            const dist = Math.hypot(this.mainStroke.endX - target.x, this.mainStroke.endY - target.y);
            if (dist < minDist) {
                minDist = dist;
                nearestTarget = target;
            }
        }
        
        if (nearestTarget && minDist < 80) {
            nearestTarget.hit = true;
            this.accuracy = Math.max(0, Math.floor(100 - minDist));
        } else {
            this.accuracy = Math.max(0, 30 - Math.floor(minDist / 10));
        }
        
        const roundScore = Math.floor(this.complexity * (this.accuracy / 50));
        this.score += roundScore;
        
        this.updateStats();
    }
    
    updateStats() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('complexity').textContent = this.complexity;
        document.getElementById('accuracy').textContent = this.accuracy + '%';
    }
    
    updateMainStroke() {
        if (!this.mainStroke) return;
        
        if (this.mainStroke.progress < 1) {
            this.mainStroke.progress += this.mainStroke.progressSpeed || 0.15;
        } else if (this.mainStroke.brightness < 1) {
            this.mainStroke.brightness += this.mainStroke.brightnessSpeed || 0.1;
        } else {
            setTimeout(() => {
                this.animating = false;
            }, 500);
        }
    }
    
    checkConnection() {
        if (!this.lightning || this.connected) return;
        
        const lowestSeg = this.lightning.segments.reduce((lowest, seg) => 
            seg.y > lowest.y ? seg : lowest, this.lightning.segments[0]);
        
        if (lowestSeg.y >= this.groundY - 30) {
            const segmentCount = this.lightning.segments.length;
            const baseProgressSpeed = 0.15;
            const speedAdjustment = Math.min(segmentCount / 20, 3);
            const progressSpeed = baseProgressSpeed * speedAdjustment;
            
            this.mainStroke = {
                startX: this.lightning.startX,
                startY: this.lightning.startY,
                endX: lowestSeg.x,
                endY: lowestSeg.y,
                progress: 0,
                brightness: 0,
                progressSpeed: progressSpeed,
                brightnessSpeed: 0.1 * speedAdjustment,
                connectTime: Date.now() - this.lightning.startTime
            };
            this.connected = true;
            this.calculateScore();
        }
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawBackground();
        this.drawGround();
        this.drawClouds();
        this.drawCharges();
        this.drawTargets();
        
        if (this.lightning) {
            this.drawLightning();
        }
        
        if (this.upwardLeader && this.upwardLeader.segments.length > 0) {
            this.drawUpwardLeader();
        }
        
        if (this.mainStroke && this.connected) {
            this.drawMainStroke();
        }
    }
    
    drawBackground() {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        gradient.addColorStop(0, '#0a0a1a');
        gradient.addColorStop(0.4, '#1a1a3a');
        gradient.addColorStop(0.7, '#2a2a5a');
        gradient.addColorStop(0.85, '#1a3a2a');
        gradient.addColorStop(1, '#0a2a1a');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        for (let i = 0; i < 50; i++) {
            const x = (i * 137) % this.canvas.width;
            const y = (i * 89) % (this.groundY - 100);
            const size = 1 + Math.random();
            this.ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + Math.random() * 0.4})`;
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    drawGround() {
        this.ctx.fillStyle = '#1a3a1a';
        this.ctx.fillRect(0, this.groundY, this.canvas.width, this.canvas.height - this.groundY);
        
        this.ctx.fillStyle = '#2a5a2a';
        for (let x = 0; x < this.canvas.width; x += 5) {
            const height = 3 + Math.random() * 5;
            this.ctx.fillRect(x, this.groundY - height, 3, height);
        }
    }
    
    drawClouds() {
        for (const cloud of this.clouds) {
            this.ctx.save();
            
            const gradient = this.ctx.createRadialGradient(
                cloud.x, cloud.y, 0,
                cloud.x, cloud.y, cloud.width / 2
            );
            gradient.addColorStop(0, `rgba(80, 80, 100, ${cloud.opacity})`);
            gradient.addColorStop(0.5, `rgba(60, 60, 80, ${cloud.opacity * 0.8})`);
            gradient.addColorStop(1, 'rgba(40, 40, 60, 0)');
            
            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.ellipse(cloud.x, cloud.y, cloud.width / 2, cloud.height / 2, 0, 0, Math.PI * 2);
            this.ctx.fill();
            
            for (let i = 0; i < 5; i++) {
                const puffX = cloud.x + (i - 2) * (cloud.width / 5);
                const puffY = cloud.y + (Math.random() - 0.5) * 20;
                const puffSize = cloud.width / 4;
                
                const puffGrad = this.ctx.createRadialGradient(
                    puffX, puffY, 0,
                    puffX, puffY, puffSize
                );
                puffGrad.addColorStop(0, `rgba(70, 70, 90, ${cloud.opacity * 0.6})`);
                puffGrad.addColorStop(1, 'rgba(50, 50, 70, 0)');
                
                this.ctx.fillStyle = puffGrad;
                this.ctx.beginPath();
                this.ctx.ellipse(puffX, puffY, puffSize, puffSize * 0.7, 0, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.restore();
        }
    }
    
    drawCharges() {
        const time = Date.now() / 1000;
        
        for (const charge of this.charges) {
            const pulse = Math.sin(time * 3 + charge.pulse) * 0.3 + 1;
            const size = charge.size * pulse;
            
            const gradient = this.ctx.createRadialGradient(
                charge.x, charge.y, 0,
                charge.x, charge.y, size * 2
            );
            
            if (charge.type === 'negative') {
                gradient.addColorStop(0, 'rgba(100, 150, 255, 0.9)');
                gradient.addColorStop(0.5, 'rgba(50, 100, 200, 0.5)');
                gradient.addColorStop(1, 'rgba(0, 50, 150, 0)');
            } else {
                gradient.addColorStop(0, 'rgba(255, 200, 100, 0.9)');
                gradient.addColorStop(0.5, 'rgba(200, 150, 50, 0.5)');
                gradient.addColorStop(1, 'rgba(150, 100, 0, 0)');
            }
            
            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(charge.x, charge.y, size * 2, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.fillStyle = charge.type === 'negative' ? '#88aaff' : '#ffcc66';
            this.ctx.beginPath();
            this.ctx.arc(charge.x, charge.y, size * 0.5, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.fillStyle = '#fff';
            this.ctx.font = `${size}px Arial`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(charge.type === 'negative' ? '-' : '+', charge.x, charge.y);
        }
    }
    
    drawTargets() {
        for (const target of this.targets) {
            this.ctx.save();
            
            if (target.type === '塔') {
                this.ctx.fillStyle = target.hit ? '#ffcc00' : '#555566';
                this.ctx.fillRect(target.x - 10, target.y, 20, target.height);
                this.ctx.beginPath();
                this.ctx.moveTo(target.x - 15, target.y);
                this.ctx.lineTo(target.x, target.y - 20);
                this.ctx.lineTo(target.x + 15, target.y);
                this.ctx.fill();
            } else if (target.type === '树') {
                this.ctx.fillStyle = '#4a3728';
                this.ctx.fillRect(target.x - 5, target.y + target.height * 0.4, 10, target.height * 0.6);
                this.ctx.fillStyle = target.hit ? '#99cc00' : '#2d5a27';
                this.ctx.beginPath();
                this.ctx.moveTo(target.x, target.y - 10);
                this.ctx.lineTo(target.x - 25, target.y + target.height * 0.5);
                this.ctx.lineTo(target.x + 25, target.y + target.height * 0.5);
                this.ctx.fill();
            } else if (target.type === '建筑') {
                this.ctx.fillStyle = target.hit ? '#ffcc00' : '#4a4a5a';
                this.ctx.fillRect(target.x - 30, target.y, 60, target.height);
                this.ctx.fillStyle = '#88ccff';
                for (let row = 0; row < 3; row++) {
                    for (let col = 0; col < 2; col++) {
                        this.ctx.fillRect(
                            target.x - 20 + col * 25,
                            target.y + 10 + row * 18,
                            15, 12
                        );
                    }
                }
            }
            
            if (target.hit) {
                this.ctx.shadowColor = '#ffcc00';
                this.ctx.shadowBlur = 20;
            }
            
            this.ctx.restore();
        }
    }
    
    drawLightning() {
        if (!this.lightning) return;
        
        this.ctx.save();
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        for (let i = 1; i < this.lightning.segments.length; i++) {
            const segment = this.lightning.segments[i];
            const parent = this.lightning.segments[segment.parent];
            
            this.ctx.strokeStyle = `rgba(150, 200, 255, ${segment.opacity * 0.6})`;
            this.ctx.lineWidth = 3;
            this.ctx.beginPath();
            this.ctx.moveTo(parent.x, parent.y);
            this.ctx.lineTo(segment.x, segment.y);
            this.ctx.stroke();
            
            this.ctx.strokeStyle = `rgba(200, 220, 255, ${segment.opacity})`;
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(parent.x, parent.y);
            this.ctx.lineTo(segment.x, segment.y);
            this.ctx.stroke();
        }
        
        this.ctx.restore();
    }
    
    drawUpwardLeader() {
        if (!this.upwardLeader || this.upwardLeader.segments.length === 0) return;
        
        this.ctx.save();
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        for (let i = 1; i < this.upwardLeader.segments.length; i++) {
            const segment = this.upwardLeader.segments[i];
            const parent = this.upwardLeader.segments[segment.parent];
            
            this.ctx.strokeStyle = 'rgba(255, 200, 100, 0.8)';
            this.ctx.lineWidth = 3;
            this.ctx.beginPath();
            this.ctx.moveTo(parent.x, parent.y);
            this.ctx.lineTo(segment.x, segment.y);
            this.ctx.stroke();
            
            this.ctx.strokeStyle = 'rgba(255, 240, 200, 1)';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(parent.x, parent.y);
            this.ctx.lineTo(segment.x, segment.y);
            this.ctx.stroke();
        }
        
        this.ctx.restore();
    }
    
    drawMainStroke() {
        if (!this.mainStroke) return;
        
        const { startX, startY, endX, endY, progress, brightness } = this.mainStroke;
        
        this.ctx.save();
        
        const glowSize = 50 + brightness * 50;
        const gradient = this.ctx.createRadialGradient(
            endX, endY, 0,
            endX, endY, glowSize
        );
        gradient.addColorStop(0, `rgba(255, 255, 200, ${brightness * 0.8})`);
        gradient.addColorStop(0.5, `rgba(255, 200, 100, ${brightness * 0.4})`);
        gradient.addColorStop(1, 'rgba(255, 150, 50, 0)');
        
        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(endX, endY, glowSize, 0, Math.PI * 2);
        this.ctx.fill();
        
        if (this.lightning) {
            const visibleCount = Math.floor(this.lightning.segments.length * progress);
            
            this.ctx.lineCap = 'round';
            this.ctx.shadowColor = '#ffffff';
            this.ctx.shadowBlur = 20 + brightness * 30;
            
            for (let i = 1; i < visibleCount; i++) {
                const segment = this.lightning.segments[i];
                const parent = this.lightning.segments[segment.parent];
                
                this.ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 + brightness * 0.2})`;
                this.ctx.lineWidth = 4 + brightness * 4;
                this.ctx.beginPath();
                this.ctx.moveTo(parent.x, parent.y);
                this.ctx.lineTo(segment.x, segment.y);
                this.ctx.stroke();
            }
        }
        
        this.ctx.restore();
    }
    
    resetGame() {
        this.lightning = null;
        this.upwardLeader = null;
        this.connected = false;
        this.mainStroke = null;
        this.animating = false;
        this.replayStartTime = null;
        
        this.initClouds();
        this.initCharges();
        this.initTargets();
        
        this.complexity = 0;
        this.accuracy = 0;
        this.updateStats();
    }
    
    async saveRecord() {
        if (this.complexity === 0 || !this.lightning) {
            alert('请先触发一次闪电！');
            return;
        }
        
        const totalDuration = this.lightning.startTime ? 
            Date.now() - this.lightning.startTime : 0;
        
        const record = {
            score: this.score,
            complexity: this.complexity,
            accuracy: this.accuracy,
            lightningData: {
                segmentCount: this.lightning.segments.length,
                connected: this.connected,
                maxDepth: this.lightning.maxDepth,
                seed: this.lightning.seed,
                totalDuration: totalDuration,
                connectTime: this.mainStroke ? this.mainStroke.connectTime : null,
                segments: this.lightning.segments.map(seg => ({
                    x: seg.x,
                    y: seg.y,
                    parent: seg.parent,
                    level: seg.level,
                    timestamp: seg.timestamp,
                    opacity: seg.opacity
                })),
                upwardLeaderSegments: this.upwardLeader && this.upwardLeader.segments.length > 0 ?
                    this.upwardLeader.segments.map(seg => ({
                        x: seg.x,
                        y: seg.y,
                        parent: seg.parent,
                        timestamp: seg.timestamp
                    })) : [],
                startPosition: {
                    x: this.lightning.startX,
                    y: this.lightning.startY
                }
            }
        };
        
        try {
            const response = await fetch('/api/lightning', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(record)
            });
            
            const result = await response.json();
            
            if (result.success) {
                alert('⚡ 闪电形态记录已保存到服务器！');
            } else {
                throw new Error(result.message);
            }
        } catch (error) {
            console.log('服务器保存失败，使用本地存储:', error);
            
            const localRecord = {
                id: Date.now(),
                date: new Date().toLocaleString('zh-CN'),
                ...record
            };
            
            let history = JSON.parse(localStorage.getItem('lightningHistory') || '[]');
            history.push(localRecord);
            localStorage.setItem('lightningHistory', JSON.stringify(history));
            
            alert('⚡ 闪电形态记录已保存到本地！');
        }
    }
    
    async showHistory() {
        const historyList = document.getElementById('historyList');
        historyList.innerHTML = '<p style="text-align: center;">加载中...</p>';
        
        let history = [];
        
        try {
            const response = await fetch('/api/lightning');
            const result = await response.json();
            
            if (result.success) {
                history = result.data;
            } else {
                throw new Error('API返回失败');
            }
        } catch (error) {
            console.log('从服务器获取失败，使用本地存储:', error);
            history = JSON.parse(localStorage.getItem('lightningHistory') || '[]');
        }
        
        if (history.length === 0) {
            historyList.innerHTML = '<p style="text-align: center; opacity: 0.7;">暂无历史记录</p>';
        } else {
            const self = this;
            historyList.innerHTML = history.slice().reverse().map((record, index) => `
                <div class="history-item" data-id="${record.id || record._id}">
                    <div class="date">${record.date}</div>
                    <div class="details">
                        <span>得分: ${record.score}</span>
                        <span>复杂度: ${record.complexity}</span>
                        <span>准确度: ${record.accuracy}%</span>
                    </div>
                    ${record.lightningData && record.lightningData.segments ? 
                        `<button class="replay-btn" data-index="${history.length - 1 - index}">
                            ⚡ 回放闪电
                        </button>` : ''}
                </div>
            `).join('');
            
            setTimeout(() => {
                document.querySelectorAll('.replay-btn').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const idx = parseInt(e.target.dataset.index);
                        self.replayLightning(history[idx]);
                    });
                });
            }, 100);
        }
        
        document.getElementById('historyModal').classList.remove('hidden');
    }
    
    replayLightning(record) {
        this.hideHistory();
        
        if (!record.lightningData || !record.lightningData.segments) {
            alert('该记录没有完整的闪电形态数据');
            return;
        }
        
        const data = record.lightningData;
        this.animating = true;
        this.connected = false;
        
        this.lightning = {
            segments: [{ ...data.segments[0] }],
            activeSegments: [],
            startX: data.startPosition.x,
            startY: data.startPosition.y,
            maxDepth: data.maxDepth,
            branchProbability: 0.35,
            seed: data.seed,
            startTime: Date.now(),
            allSegments: data.segments,
            replayMode: true
        };
        
        if (data.upwardLeaderSegments && data.upwardLeaderSegments.length > 0) {
            this.upwardLeader = {
                segments: [],
                activeSegments: [],
                growing: true,
                allSegments: data.upwardLeaderSegments,
                replayMode: true
            };
        } else {
            this.upwardLeader = {
                segments: [],
                activeSegments: [],
                growing: false,
                allSegments: []
            };
        }
        
        this.targets.forEach(t => t.hit = false);
        this.complexity = record.complexity;
        this.accuracy = record.accuracy;
        this.updateStats();
        
        this.replayStartTime = Date.now();
        this.replayTotalDuration = data.totalDuration || 2000;
        this.replayConnectTime = data.connectTime || this.replayTotalDuration * 0.7;
        this.replayAnimation();
    }
    
    replayAnimation() {
        if (!this.lightning || !this.lightning.replayMode) return;
        
        const elapsed = Date.now() - this.replayStartTime;
        const progress = Math.min(elapsed / this.replayTotalDuration, 1);
        
        const visibleSegments = this.lightning.allSegments.filter(seg => 
            (seg.timestamp || 0) <= progress * this.replayTotalDuration
        );
        this.lightning.segments = visibleSegments;
        
        if (this.upwardLeader.allSegments && this.upwardLeader.allSegments.length > 0) {
            const visibleUpward = this.upwardLeader.allSegments.filter(seg =>
                (seg.timestamp || 0) + 100 <= progress * this.replayTotalDuration
            );
            this.upwardLeader.segments = visibleUpward;
        }
        
        if (progress >= this.replayConnectTime / this.replayTotalDuration && !this.connected) {
            this.connected = true;
            
            const lastSeg = visibleSegments[visibleSegments.length - 1];
            this.mainStroke = {
                startX: this.lightning.startX,
                startY: this.lightning.startY,
                endX: lastSeg ? lastSeg.x : this.lightning.startX,
                endY: lastSeg ? lastSeg.y : this.lightning.startY,
                progress: 0,
                brightness: 0,
                progressSpeed: 0.08,
                brightnessSpeed: 0.05
            };
        }
        
        if (this.connected && this.mainStroke) {
            if (this.mainStroke.progress < 1) {
                this.mainStroke.progress += this.mainStroke.progressSpeed;
            } else if (this.mainStroke.brightness < 1) {
                this.mainStroke.brightness += this.mainStroke.brightnessSpeed;
            }
        }
        
        if (progress < 1 || (this.mainStroke && this.mainStroke.brightness < 1)) {
            requestAnimationFrame(() => this.replayAnimation());
        } else {
            setTimeout(() => {
                this.animating = false;
            }, 500);
        }
    }
    
    hideHistory() {
        document.getElementById('historyModal').classList.add('hidden');
    }
    
    update() {
        if (!this.animating) return;
        
        if (this.lightning && this.lightning.replayMode) return;
        
        if (!this.connected) {
            if (Math.random() < 0.3) {
                this.updateLightning();
            }
            if (Math.random() < 0.25) {
                this.updateUpwardLeader();
            }
        } else {
            this.updateMainStroke();
        }
    }
    
    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new LightningSimulator();
});