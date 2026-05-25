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
        
        this.pipeline = {
            generationRate: 2,
            renderDelay: 50,
            lastGenerateTime: 0,
            isGenerating: false
        };
        
        this.visualEffects = {
            glowIntensity: 0.8,
            flickerSpeed: 0.3,
            trailLength: 3
        };
        
        this.randomEngine = {
            seed: 0,
            state: 0,
            init(seed) {
                this.seed = seed;
                this.state = seed;
                return this;
            },
            next() {
                this.state = (this.state * 1103515245 + 12345) & 0x7fffffff;
                return this.state / 0x7fffffff;
            },
            nextRange(min, max) {
                return min + this.next() * (max - min);
            }
        };
        
        this.sessionId = this.generateSessionId();
        this.lightningCounter = 0;
        
        this.score = 0;
        this.complexity = 0;
        this.accuracy = 0;
        
        this.initClouds();
        this.initCharges();
        this.initTargets();
        this.setupEvents();
        this.gameLoop();
        
        console.log(`⚡ 雷电模拟器初始化完成`);
        console.log(`📍 会话ID: ${this.sessionId}`);
    }

    generateSessionId() {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substr(2, 9);
        const perf = performance.now().toString(36).replace('.', '');
        return `${timestamp}-${random}-${perf}`.substring(0, 32);
    }

    generateDiversitySeed() {
        const timeMs = Date.now();
        const perfNow = Math.floor(performance.now() * 1000);
        const randomJitter = Math.floor(Math.random() * 1000000);
        const mouseJitter = (this.lastMouseX || 0) * 1000 + (this.lastMouseY || 0);
        const counter = this.lightningCounter++;
        
        const combined = timeMs * 10000000 + perfNow + randomJitter + mouseJitter + counter;
        return combined;
    }

    seededRandom(seed) {
        const x = Math.sin(seed) * 10000;
        return x - Math.floor(x);
    }

    setupCanvas() {
        this.canvas.width = 900;
        this.canvas.height = 600;
        this.groundY = this.canvas.height - 80;
    }

    setupEvents() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.lastMouseX = e.clientX - rect.left;
            this.lastMouseY = e.clientY - rect.top;
        });
        
        document.getElementById('resetBtn').addEventListener('click', () => this.resetGame());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveRecord());
        document.getElementById('historyBtn').addEventListener('click', () => this.showHistory());
        document.querySelector('.close').addEventListener('click', () => this.hideHistory());
        
        document.getElementById('growthSpeed').addEventListener('input', (e) => {
            this.pipeline.generationRate = parseInt(e.target.value);
            document.getElementById('growthSpeedVal').textContent = e.target.value;
        });
        
        document.getElementById('glowIntensity').addEventListener('input', (e) => {
            this.visualEffects.glowIntensity = parseInt(e.target.value) / 100;
            document.getElementById('glowIntensityVal').textContent = e.target.value + '%';
        });
        
        document.getElementById('flickerSpeed').addEventListener('input', (e) => {
            this.visualEffects.flickerSpeed = parseInt(e.target.value) / 100;
            document.getElementById('flickerSpeedVal').textContent = e.target.value + '%';
        });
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

    triggerLightning(startX, startY) {
        this.animating = true;
        this.connected = false;
        this.pipeline.isGenerating = true;
        this.pipeline.lastGenerateTime = Date.now();
        
        const diversitySeed = this.generateDiversitySeed();
        const rng = this.randomEngine.init(diversitySeed);
        
        const maxDepthVariation = rng.nextRange(10, 18);
        const branchProbVariation = rng.nextRange(0.2, 0.45);
        const startJitterX = rng.nextRange(-25, 25);
        const startJitterY = rng.nextRange(-10, 10);
        const angleBaseVariation = rng.nextRange(-0.15, 0.15);
        const stepLengthVariation = rng.nextRange(0.8, 1.3);
        const branchAngleVariation = rng.nextRange(0.5, 1.0);
        
        this.lightning = {
            segments: [{
                x: startX + startJitterX,
                y: Math.min(startY + 30 + startJitterY, 150),
                parent: null,
                level: 0,
                opacity: 1,
                timestamp: 0,
                rendered: false,
                glowPhase: rng.next() * Math.PI * 2,
                branchId: 0
            }],
            activeSegments: [0],
            renderedSegments: [],
            startX: startX,
            startY: Math.min(startY + 30, 150),
            maxDepth: Math.floor(maxDepthVariation),
            branchProbability: branchProbVariation,
            seed: diversitySeed,
            sessionId: this.sessionId,
            startTime: Date.now(),
            generationComplete: false,
            nextBranchId: 1,
            rngSeed: diversitySeed,
            angleBaseVariation,
            stepLengthVariation,
            branchAngleVariation,
            potentialField: this.generatePotentialField(startX, startY),
            rng: rng
        };
        
        this.upwardLeader = {
            segments: [],
            activeSegments: [],
            renderedSegments: [],
            growing: false,
            targetX: null,
            targetY: null,
            startTime: null
        };
        
        this.targets.forEach(t => t.hit = false);
    }

    generatePotentialField(cloudX, cloudY) {
        const field = [];
        const resolution = 20;
        
        for (let y = 0; y < this.canvas.height; y += resolution) {
            const row = [];
            for (let x = 0; x < this.canvas.width; x += resolution) {
                let potential = 0;
                const r1 = Math.sqrt((x - cloudX)**2 + (y - cloudY)**2) / 50 + 0.1;
                potential += -1e6 / r1;
                
                for (const target of this.targets) {
                    const r2 = Math.sqrt((x - target.x)**2 + (y - (target.y))**2) / 30 + 0.1;
                    potential += 5e5 / r2;
                }
                
                const groundDist = this.groundY - y;
                if (groundDist > 0) {
                    potential += 3e5 / (groundDist / 20 + 0.5);
                }
                
                row.push({ x, y, potential });
            }
            field.push(row);
        }
        return field;
    }

    getPotentialGradient(x, y) {
        if (!this.lightning || !this.lightning.potentialField) {
            return { dx: 0, dy: 1 };
        }
        
        const resolution = 20;
        const gridX = Math.floor(x / resolution);
        const gridY = Math.floor(y / resolution);
        
        if (gridY < 0 || gridY >= this.lightning.potentialField.length - 1 ||
            gridX < 0 || gridX >= this.lightning.potentialField[0].length - 1) {
            return { dx: 0, dy: 1 };
        }
        
        const current = this.lightning.potentialField[gridY][gridX];
        const right = this.lightning.potentialField[gridY][gridX + 1];
        const down = this.lightning.potentialField[gridY + 1][gridX];
        
        const dx = (right.potential - current.potential) / resolution;
        const dy = (down.potential - current.potential) / resolution;
        
        const magnitude = Math.sqrt(dx*dx + dy*dy) || 1;
        return { dx: dx/magnitude, dy: dy/magnitude };
    }

    generateNextBranches() {
        if (!this.lightning || this.lightning.generationComplete || !this.pipeline.isGenerating) {
            return;
        }

        const currentTime = Date.now() - this.lightning.startTime;
        const newSegments = [];
        const newActiveSegments = [];
        const activeSegments = [...this.lightning.activeSegments];
        const rng = this.lightning.rng;
        
        for (const segIndex of activeSegments) {
            const segment = this.lightning.segments[segIndex];
            
            if (segment.level >= this.lightning.maxDepth) continue;
            if (segment.y >= this.groundY - 40) continue;
            
            const segSeed = rng.next() * 1000000;
            const gradient = this.getPotentialGradient(segment.x, segment.y);
            
            const baseStep = 12 * this.lightning.stepLengthVariation;
            const stepLength = baseStep + rng.next() * 18;
            const randomAngle = (rng.next() - 0.5) * 1.5 + this.lightning.angleBaseVariation;
            const gradientWeight = 0.4;
            
            const directionX = gradientWeight * gradient.dx + (1 - gradientWeight) * Math.sin(randomAngle);
            const directionY = gradientWeight * Math.max(gradient.dy, 0.3) + (1 - gradientWeight) * Math.abs(Math.cos(randomAngle));
            
            const magnitude = Math.sqrt(directionX**2 + directionY**2) || 1;
            const newX = Math.max(50, Math.min(this.canvas.width - 50, 
                segment.x + (directionX/magnitude) * stepLength));
            const newY = segment.y + Math.abs((directionY/magnitude) * stepLength);
            
            const newSegIndex = this.lightning.segments.length + newSegments.length;
            newSegments.push({
                x: newX,
                y: newY,
                parent: segIndex,
                level: segment.level + 1,
                opacity: 1,
                timestamp: currentTime,
                rendered: false,
                glowPhase: rng.next() * Math.PI * 2,
                branchId: this.lightning.nextBranchId++,
                seedOffset: segSeed
            });
            newActiveSegments.push(newSegIndex);
            
            if (rng.next() < this.lightning.branchProbability && segment.level < 10) {
                const branchSeed = segSeed + 1000;
                const branchAngle = randomAngle + (rng.next() > 0.5 ? 
                    0.7 * this.lightning.branchAngleVariation : 
                    -0.7 * this.lightning.branchAngleVariation);
                const branchStep = stepLength * (0.55 + rng.next() * 0.2);
                
                const branchDirX = gradientWeight * gradient.dx * 0.5 + Math.sin(branchAngle) * (1 - gradientWeight);
                const branchDirY = gradientWeight * Math.max(gradient.dy, 0.2) + Math.abs(Math.cos(branchAngle)) * (1 - gradientWeight);
                const branchMag = Math.sqrt(branchDirX**2 + branchDirY**2) || 1;
                
                newSegments.push({
                    x: Math.max(50, Math.min(this.canvas.width - 50, 
                        segment.x + (branchDirX/branchMag) * branchStep)),
                    y: segment.y + Math.abs((branchDirY/branchMag) * branchStep),
                    parent: segIndex,
                    level: segment.level + 1,
                    opacity: 0.7 + rng.next() * 0.15,
                    timestamp: currentTime + 10 + rng.next() * 10,
                    rendered: false,
                    glowPhase: rng.next() * Math.PI * 2,
                    branchId: this.lightning.nextBranchId++,
                    seedOffset: branchSeed
                });
                newActiveSegments.push(this.lightning.segments.length + newSegments.length - 1);
            }
            
            for (const target of this.targets) {
                const dist = Math.sqrt((newX - target.x)**2 + (newY - target.y)**2);
                if (dist < 60 && !this.upwardLeader.growing) {
                    this.initUpwardLeader(target.x, target.y, rng);
                }
            }
        }
        
        if (newSegments.length > 0) {
            this.lightning.segments.push(...newSegments);
            this.lightning.activeSegments = newActiveSegments;
        } else {
            this.lightning.activeSegments = [];
        }
        
        if (this.lightning.activeSegments.length === 0 || 
            this.lightning.segments.some(s => s.y >= this.groundY - 30)) {
            this.lightning.generationComplete = true;
            this.pipeline.isGenerating = false;
            this.checkConnection();
        }
    }

    initUpwardLeader(targetX, targetY, rng = null) {
        if (this.upwardLeader.growing) return;
        
        const baseRng = rng || this.lightning?.rng || { next: () => Math.random() };
        const startTime = this.lightning ? Date.now() - this.lightning.startTime : 0;
        
        this.upwardLeader = {
            segments: [{
                x: targetX,
                y: targetY,
                parent: null,
                level: 0,
                opacity: 1,
                timestamp: startTime,
                rendered: false,
                glowPhase: baseRng.next() * Math.PI * 2
            }],
            activeSegments: [0],
            renderedSegments: [],
            growing: true,
            targetX: targetX,
            targetY: targetY,
            startTime: Date.now(),
            seed: this.lightning?.seed || Date.now(),
            rng: baseRng
        };
    }

    generateUpwardLeader() {
        if (!this.upwardLeader.growing || this.upwardLeader.activeSegments.length === 0) {
            return;
        }
        if (!this.lightning || this.lightning.segments.length < 8) return;

        const currentTime = Date.now() - this.lightning.startTime;
        const lowestSeg = this.lightning.segments.reduce((lowest, seg) => 
            seg.y > lowest.y ? seg : lowest, this.lightning.segments[0]);

        const newSegments = [];
        const newActive = [];
        const activeSegments = [...this.upwardLeader.activeSegments];
        
        for (const segIndex of activeSegments) {
            const segment = this.upwardLeader.segments[segIndex];
            
            const dx = lowestSeg.x - segment.x;
            const dy = lowestSeg.y - segment.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < 35) {
                this.connectLeaders(segment, lowestSeg);
                return;
            }
            
            const stepLength = 18 + Math.random() * 12;
            const randomAngle = (Math.random() - 0.5) * 0.6;
            const baseAngle = Math.atan2(dy, dx);
            const angle = baseAngle + randomAngle;
            
            const newX = segment.x + Math.cos(angle) * stepLength;
            const newY = segment.y + Math.sin(angle) * stepLength;
            
            const newSegIndex = this.upwardLeader.segments.length + newSegments.length;
            newSegments.push({
                x: newX,
                y: newY,
                parent: segIndex,
                level: segment.level + 1,
                opacity: 1,
                timestamp: currentTime,
                rendered: false,
                glowPhase: Math.random() * Math.PI * 2
            });
            newActive.push(newSegIndex);
        }
        
        if (newSegments.length > 0) {
            this.upwardLeader.segments.push(...newSegments);
            this.upwardLeader.activeSegments = newActive;
        } else {
            this.upwardLeader.activeSegments = [];
        }
    }

    connectLeaders(upwardSeg, downwardSeg) {
        this.connected = true;
        this.upwardLeader.growing = false;
        this.pipeline.isGenerating = false;
        
        const connectTime = Date.now() - this.lightning.startTime;
        
        this.mainStroke = {
            startX: this.lightning.startX,
            startY: this.lightning.startY,
            endX: upwardSeg.x,
            endY: upwardSeg.y,
            connectTime: connectTime,
            brightness: 0,
            peakBrightness: 0,
            flickerPhase: 0,
            propagationProgress: 0,
            wavefront: []
        };
        
        this.calculateScore();
    }

    updateMainStroke() {
        if (!this.mainStroke) return;
        
        const time = Date.now() - this.lightning.startTime - this.mainStroke.connectTime;
        
        if (this.mainStroke.propagationProgress < 1) {
            this.mainStroke.propagationProgress += 0.03;
        }
        
        const flickerSpeed = 0.15;
        this.mainStroke.flickerPhase += flickerSpeed;
        const flicker = Math.sin(this.mainStroke.flickerPhase) * 0.2 + 0.8;
        
        if (time < 300) {
            this.mainStroke.brightness = Math.min(1, time / 150) * flicker;
            this.mainStroke.peakBrightness = Math.max(this.mainStroke.peakBrightness, this.mainStroke.brightness);
        } else if (time < 800) {
            this.mainStroke.brightness = (1 - (time - 300) / 500) * this.mainStroke.peakBrightness * flicker;
        } else {
            this.mainStroke.brightness = 0;
            setTimeout(() => {
                this.animating = false;
            }, 200);
        }
    }

    checkConnection() {
        if (!this.lightning || this.connected) return;
        
        const lowestSeg = this.lightning.segments.reduce((lowest, seg) => 
            seg.y > lowest.y ? seg : lowest, this.lightning.segments[0]);
        
        if (lowestSeg.y >= this.groundY - 30) {
            this.connected = true;
            this.pipeline.isGenerating = false;
            
            this.mainStroke = {
                startX: this.lightning.startX,
                startY: this.lightning.startY,
                endX: lowestSeg.x,
                endY: lowestSeg.y,
                connectTime: Date.now() - this.lightning.startTime,
                brightness: 0,
                peakBrightness: 0,
                flickerPhase: 0,
                propagationProgress: 0,
                wavefront: []
            };
            
            this.calculateScore();
        }
    }

    calculateScore() {
        const branchCount = this.lightning.segments.length;
        const levels = Math.max(...this.lightning.segments.map(s => s.level));
        
        this.complexity = Math.floor(branchCount * 2 + levels * 5);
        
        let nearestTarget = null;
        let minDist = Infinity;
        for (const target of this.targets) {
            const dist = Math.sqrt((this.mainStroke.endX - target.x)**2 + (this.mainStroke.endY - target.y)**2);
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

    update() {
        if (!this.animating) return;
        
        const now = Date.now();
        
        if (this.pipeline.isGenerating) {
            for (let i = 0; i < this.pipeline.generationRate; i++) {
                this.generateNextBranches();
            }
            if (this.upwardLeader.growing) {
                this.generateUpwardLeader();
            }
        }
        
        if (this.connected) {
            this.updateMainStroke();
        }
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawBackground();
        this.drawGround();
        this.drawClouds();
        this.drawCharges();
        this.drawTargets();
        
        if (this.lightning && this.lightning.segments.length > 0) {
            this.drawLightningPipeline();
        }
        
        if (this.upwardLeader && this.upwardLeader.segments.length > 0) {
            this.drawUpwardLeaderPipeline();
        }
        
        if (this.mainStroke && this.connected) {
            this.drawMainStrokePipeline();
        }
    }

    drawLightningPipeline() {
        const currentTime = Date.now() - this.lightning.startTime;
        
        for (let i = 1; i < this.lightning.segments.length; i++) {
            const segment = this.lightning.segments[i];
            const parent = this.lightning.segments[segment.parent];
            if (!parent) continue;
            
            const age = currentTime - segment.timestamp;
            const fadeIn = Math.min(1, age / 80);
            const fadeOut = Math.max(0.3, 1 - age / 2000);
            
            segment.glowPhase += this.visualEffects.flickerSpeed;
            const glow = Math.sin(segment.glowPhase) * 0.3 + 0.7;
            
            this.drawLightningSegment(
                parent.x, parent.y, segment.x, segment.y,
                segment.opacity * fadeIn * fadeOut * glow,
                this.visualEffects.glowIntensity * glow
            );
        }
    }

    drawLightningSegment(x1, y1, x2, y2, opacity, glowIntensity) {
        const gradient = this.ctx.createLinearGradient(x1, y1, x2, y2);
        gradient.addColorStop(0, `rgba(150, 200, 255, ${opacity * 0.4})`);
        gradient.addColorStop(0.5, `rgba(180, 220, 255, ${opacity * 0.6})`);
        gradient.addColorStop(1, `rgba(150, 200, 255, ${opacity * 0.4})`);
        
        this.ctx.strokeStyle = gradient;
        this.ctx.lineWidth = 4 + glowIntensity * 2;
        this.ctx.lineCap = 'round';
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
        
        this.ctx.strokeStyle = `rgba(220, 240, 255, ${opacity})`;
        this.ctx.lineWidth = 1.5;
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
        
        this.ctx.shadowColor = `rgba(100, 180, 255, ${opacity * glowIntensity})`;
        this.ctx.shadowBlur = 8 * glowIntensity;
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.8})`;
        this.ctx.lineWidth = 0.5;
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;
    }

    drawUpwardLeaderPipeline() {
        const baseTime = this.upwardLeader.startTime || this.lightning.startTime;
        const currentTime = Date.now() - baseTime;
        
        for (let i = 1; i < this.upwardLeader.segments.length; i++) {
            const segment = this.upwardLeader.segments[i];
            const parent = this.upwardLeader.segments[segment.parent];
            if (!parent) continue;
            
            const age = currentTime - segment.timestamp;
            const fadeIn = Math.min(1, age / 60);
            
            segment.glowPhase += this.visualEffects.flickerSpeed * 1.2;
            const glow = Math.sin(segment.glowPhase) * 0.25 + 0.75;
            
            this.drawUpwardSegment(
                parent.x, parent.y, segment.x, segment.y,
                fadeIn * glow
            );
        }
    }

    drawUpwardSegment(x1, y1, x2, y2, opacity) {
        const gradient = this.ctx.createLinearGradient(x1, y1, x2, y2);
        gradient.addColorStop(0, `rgba(255, 180, 100, ${opacity * 0.5})`);
        gradient.addColorStop(0.5, `rgba(255, 200, 120, ${opacity * 0.7})`);
        gradient.addColorStop(1, `rgba(255, 180, 100, ${opacity * 0.5})`);
        
        this.ctx.strokeStyle = gradient;
        this.ctx.lineWidth = 3.5;
        this.ctx.lineCap = 'round';
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
        
        this.ctx.shadowColor = `rgba(255, 150, 50, ${opacity})`;
        this.ctx.shadowBlur = 10;
        this.ctx.strokeStyle = `rgba(255, 240, 200, ${opacity})`;
        this.ctx.lineWidth = 1.2;
        this.ctx.beginPath();
        this.ctx.moveTo(x1, y1);
        this.ctx.lineTo(x2, y2);
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;
    }

    drawMainStrokePipeline() {
        if (!this.mainStroke || this.mainStroke.brightness <= 0) return;
        
        const { brightness, propagationProgress } = this.mainStroke;
        
        const glowSize = 40 + brightness * 60;
        const outerGlow = this.ctx.createRadialGradient(
            this.mainStroke.endX, this.mainStroke.endY, 0,
            this.mainStroke.endX, this.mainStroke.endY, glowSize
        );
        outerGlow.addColorStop(0, `rgba(255, 255, 220, ${brightness * 0.7})`);
        outerGlow.addColorStop(0.3, `rgba(255, 220, 150, ${brightness * 0.4})`);
        outerGlow.addColorStop(0.6, `rgba(255, 180, 100, ${brightness * 0.2})`);
        outerGlow.addColorStop(1, 'rgba(255, 150, 50, 0)');
        
        this.ctx.fillStyle = outerGlow;
        this.ctx.beginPath();
        this.ctx.arc(this.mainStroke.endX, this.mainStroke.endY, glowSize, 0, Math.PI * 2);
        this.ctx.fill();
        
        if (this.lightning) {
            const visibleCount = Math.floor(this.lightning.segments.length * propagationProgress);
            
            this.ctx.lineCap = 'round';
            this.ctx.shadowColor = `rgba(255, 255, 255, ${brightness})`;
            this.ctx.shadowBlur = 15 + brightness * 25;
            
            for (let i = 1; i < Math.min(visibleCount, this.lightning.segments.length); i++) {
                const segment = this.lightning.segments[i];
                const parent = this.lightning.segments[segment.parent];
                if (!parent) continue;
                
                this.ctx.strokeStyle = `rgba(255, 255, 255, ${brightness * 0.9})`;
                this.ctx.lineWidth = 2 + brightness * 3;
                this.ctx.beginPath();
                this.ctx.moveTo(parent.x, parent.y);
                this.ctx.lineTo(segment.x, segment.y);
                this.ctx.stroke();
            }
            
            this.ctx.shadowBlur = 0;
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

    resetGame() {
        this.lightning = null;
        this.upwardLeader = null;
        this.connected = false;
        this.mainStroke = null;
        this.animating = false;
        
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
        
        const totalDuration = Date.now() - this.lightning.startTime;
        const connectTime = this.mainStroke?.connectTimeMs || null;
        
        const timeStamps = this.lightning.segments.map(s => s.timestamp).filter(t => t !== undefined);
        const timeSeriesStats = timeStamps.length > 0 ? {
            startTimeMs: Math.min(...timeStamps),
            endTimeMs: Math.max(...timeStamps),
            durationMs: Math.max(...timeStamps) - Math.min(...timeStamps),
            uniqueTimestamps: timeStamps.length,
            frames: Math.ceil(Math.max(...timeStamps) / 16.67)
        } : null;
        
        const record = {
            score: this.score,
            complexity: this.complexity,
            accuracy: this.accuracy,
            lightningData: {
                segmentCount: this.lightning.segments.length,
                connected: this.connected,
                maxDepth: this.lightning.maxDepth,
                seed: this.lightning.seed,
                rngSeed: this.lightning.rngSeed,
                sessionId: this.sessionId,
                totalDuration: totalDuration,
                connectTime: connectTime,
                generationParams: {
                    maxDepth: this.lightning.maxDepth,
                    branchProbability: this.lightning.branchProbability,
                    angleBaseVariation: this.lightning.angleBaseVariation,
                    stepLengthVariation: this.lightning.stepLengthVariation,
                    branchAngleVariation: this.lightning.branchAngleVariation
                },
                timeSeriesStats,
                startPosition: {
                    x: this.lightning.startX,
                    y: this.lightning.startY
                },
                segments: this.lightning.segments.map(seg => ({
                    x: Math.round(seg.x * 1000) / 1000,
                    y: Math.round(seg.y * 1000) / 1000,
                    parent: seg.parent,
                    level: seg.level,
                    timestamp: seg.timestamp,
                    opacity: Math.round(seg.opacity * 1000) / 1000,
                    branchId: seg.branchId
                })),
                upwardLeaderSegments: this.upwardLeader?.segments?.map(seg => ({
                    x: Math.round(seg.x * 1000) / 1000,
                    y: Math.round(seg.y * 1000) / 1000,
                    parent: seg.parent,
                    level: seg.level,
                    timestamp: seg.timestamp,
                    opacity: Math.round(seg.opacity * 1000) / 1000
                })) || [],
                clientMetadata: {
                    timestamp: Date.now(),
                    isoTime: new Date().toISOString(),
                    userAgent: navigator.userAgent,
                    screenSize: {
                        width: screen.width,
                        height: screen.height
                    },
                    viewport: {
                        width: window.innerWidth,
                        height: window.innerHeight
                    }
                }
            }
        };
        
        try {
            const response = await fetch('/api/lightning', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(record)
            });
            
            const result = await response.json();
            
            if (result.success) {
                alert(`⚡ 记录已保存！\nID: ${result.recordId}\n分支数: ${record.lightningData.segmentCount}\n种子: ${record.lightningData.seed}`);
                console.log('保存成功:', result.recordId);
            } else {
                throw new Error(result.message || 'API返回失败');
            }
        } catch (error) {
            console.log('服务器保存失败，保存到本地:', error);
            
            const localRecord = {
                id: Date.now(),
                date: new Date().toLocaleString('zh-CN'),
                ...record,
                savedTo: 'localStorage'
            };
            
            let history = JSON.parse(localStorage.getItem('lightningHistory_v2') || '[]');
            history.push(localRecord);
            localStorage.setItem('lightningHistory_v2', JSON.stringify(history));
            
            alert(`⚡ 记录已保存到本地！\n分支数: ${record.lightningData.segmentCount}\n种子: ${record.lightningData.seed}`);
        }
    }

    async showHistory() {
        const modal = document.getElementById('historyModal');
        const list = document.getElementById('historyList');
        
        try {
            const response = await fetch('/api/lightning');
            const data = await response.json();
            
            if (data.data && data.data.length > 0) {
                list.innerHTML = data.data.slice().reverse().map(r => `
                    <div style="padding:10px;margin:5px 0;background:rgba(255,255,255,0.1);border-radius:8px;">
                        <div style="color:#ffd700;font-weight:bold;">得分: ${r.score}</div>
                        <div style="color:#aaa;font-size:0.9em;">
                            复杂度: ${r.complexity} | 准确度: ${r.accuracy}%
                        </div>
                    </div>
                `).join('');
            } else {
                list.innerHTML = '<p style="text-align:center;color:#aaa;">暂无历史记录</p>';
            }
        } catch (e) {
            list.innerHTML = '<p style="text-align:center;color:#aaa;">暂无历史记录</p>';
        }
        
        modal.classList.remove('hidden');
    }

    hideHistory() {
        document.getElementById('historyModal').classList.add('hidden');
    }

    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.simulator = new LightningSimulator();
});
