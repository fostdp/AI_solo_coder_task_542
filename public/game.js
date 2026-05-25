class Game {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.physics = new PhysicsEngine();
        this.score = 0;
        this.energy = 100;
        this.isPaused = false;
        this.targetOrbitRadius = 80000;
        this.targetEccentricity = 0.1;
        this.targetHoldTime = 0;
        this.targetHoldDuration = 10000;
        this.lastTime = 0;
        this.simulationTime = 0;
        this.adaptiveSampler = new AdaptiveSampler();
        this.backendRecords = [];
        this.lastBackendSendTime = 0;
        this.backendSendInterval = 5000;
        
        this.initCanvas();
        this.initPhysics();
        this.initControls();
        this.animate();
    }
    
    initCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
        
        window.addEventListener('resize', () => {
            const rect = this.canvas.getBoundingClientRect();
            this.canvas.width = rect.width;
            this.canvas.height = rect.height;
            this.centerX = this.canvas.width / 2;
            this.centerY = this.canvas.height / 2;
        });
    }
    
    initPhysics() {
        const earth = new CelestialBody({
            mass: 5.972e24,
            radius: 6371,
            position: { x: 0, y: 0 },
            color: '#4A90D9',
            name: 'earth'
        });
        
        const moon = new CelestialBody({
            mass: 7.342e22,
            radius: 1737,
            position: { x: 384400, y: 0 },
            orbitRadius: 384400,
            angularVelocity: 0.0001,
            color: '#C0C0C0',
            name: 'moon'
        });
        
        this.physics.addBody(earth);
        this.physics.addBody(moon);
        
        try {
            const saved = localStorage.getItem('tidalForceOrbitRecords');
            this.orbitRecords = saved ? JSON.parse(saved) : [];
        } catch (e) {
            this.orbitRecords = [];
        }
    }
    
    initControls() {
        const orbitRadiusSlider = document.getElementById('orbitRadius');
        const orbitAngleSlider = document.getElementById('orbitAngle');
        const timeScaleSlider = document.getElementById('timeScale');
        const placeBtn = document.getElementById('placeSatellite');
        const pauseBtn = document.getElementById('pauseBtn');
        const resetBtn = document.getElementById('resetBtn');
        
        orbitRadiusSlider.addEventListener('input', (e) => {
            document.getElementById('orbitRadiusValue').textContent = e.target.value;
        });
        
        orbitAngleSlider.addEventListener('input', (e) => {
            document.getElementById('orbitAngleValue').textContent = e.target.value + '°';
        });
        
        timeScaleSlider.addEventListener('input', (e) => {
            document.getElementById('timeScaleValue').textContent = e.target.value + 'x';
            this.physics.timeScale = parseInt(e.target.value);
        });
        
        placeBtn.addEventListener('click', () => this.placeSatellite());
        pauseBtn.addEventListener('click', () => this.togglePause());
        resetBtn.addEventListener('click', () => this.reset());
    }
    
    placeSatellite() {
        if (this.energy < 20) {
            alert('能量不足！');
            return;
        }
        
        const orbitRadius = parseInt(document.getElementById('orbitRadius').value);
        const orbitAngle = parseInt(document.getElementById('orbitAngle').value) * Math.PI / 180;
        
        const earth = this.physics.getEarth();
        const x = orbitRadius * 1000 * Math.cos(orbitAngle);
        const y = orbitRadius * 1000 * Math.sin(orbitAngle);
        
        const v = Math.sqrt(G * earth.mass / (orbitRadius * 1000));
        const vx = -v * Math.sin(orbitAngle);
        const vy = v * Math.cos(orbitAngle);
        
        const satellite = new Satellite({
            position: new Vector2(x, y),
            velocity: new Vector2(vx, vy)
        });
        
        this.physics.addSatellite(satellite);
        this.energy -= 20;
        this.updateUI();
    }
    
    togglePause() {
        this.isPaused = !this.isPaused;
        document.getElementById('pauseBtn').textContent = this.isPaused ? '▶️ 继续' : '⏸️ 暂停';
    }
    
    reset() {
        this.physics.removeAllSatellites();
        this.score = 0;
        this.energy = 100;
        this.targetHoldTime = 0;
        this.updateUI();
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('energy').textContent = Math.floor(this.energy);
        
        const statusDiv = document.getElementById('satelliteStatus');
        const samplerStats = this.adaptiveSampler.getStats();
        
        if (this.physics.satellites.length === 0) {
            statusDiv.innerHTML = `
                <p>暂无卫星</p>
                <p style="font-size: 11px; color: #888;">累计采样: ${samplerStats.totalSamples} 次</p>
            `;
        } else {
            const sat = this.physics.satellites[this.physics.satellites.length - 1];
            const force = this.physics.forceCalculator.calculateTotalAcceleration(sat.position, this.physics.bodies);
            const forceMag = force.length();
            
            const interval = this.adaptiveSampler.calculateDynamicInterval(
                Math.abs(forceMag - samplerStats.lastForceMagnitude) / Math.max(samplerStats.lastForceMagnitude, 1e-10)
            );
            
            statusDiv.innerHTML = `
                <p>轨道半长轴: <strong>${(sat.orbitalElements.semiMajorAxis / 1000).toFixed(0)} km</strong></p>
                <p>偏心率: <strong>${sat.orbitalElements.eccentricity.toFixed(4)}</strong></p>
                <p>能量: <strong>${sat.energy.toExponential(2)} J/kg</strong></p>
                <p>角动量: <strong>${sat.angularMomentum.toExponential(2)} m²/s</strong></p>
                <p>目标保持: <strong>${(this.targetHoldTime / 1000).toFixed(1)}s</strong></p>
                <hr style="border-color: #444; margin: 8px 0;">
                <p style="font-size: 11px; color: #888;">积分方法: <strong style="color: #4A90D9;">RK4</strong></p>
                <p style="font-size: 11px; color: #888;">潮汐力强度: <strong>${forceMag.toExponential(2)} m/s²</strong></p>
                <p style="font-size: 11px; color: #888;">采样间隔: <strong>${interval} 帧</strong></p>
                <p style="font-size: 11px; color: #888;">累计采样: <strong>${samplerStats.totalSamples} 次</strong></p>
            `;
        }
    }
    
    checkScoring() {
        if (this.physics.satellites.length === 0) return;
        
        const sat = this.physics.satellites[this.physics.satellites.length - 1];
        const currentRadius = sat.orbitalElements.semiMajorAxis / 1000;
        const currentEccentricity = sat.orbitalElements.eccentricity;
        
        const radiusDiff = Math.abs(currentRadius - this.targetOrbitRadius);
        const radiusThreshold = 10000;
        
        if (radiusDiff < radiusThreshold && currentEccentricity < this.targetEccentricity) {
            this.targetHoldTime += 16;
            
            const radiusScore = Math.max(0, 100 - (radiusDiff / radiusThreshold * 100));
            const eccentricityScore = Math.max(0, 100 - (currentEccentricity / this.targetEccentricity * 100));
            
            if (this.targetHoldTime >= this.targetHoldDuration) {
                const totalScore = Math.floor((radiusScore + eccentricityScore) / 2);
                this.score += totalScore;
                this.energy = Math.min(100, this.energy + 30);
                this.targetHoldTime = 0;
                this.saveOrbitRecord(sat, totalScore);
            }
        } else {
            this.targetHoldTime = Math.max(0, this.targetHoldTime - 50);
        }
    }
    
    saveOrbitRecord(satellite, score) {
        const record = {
            id: Date.now(),
            score: score,
            semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
            eccentricity: satellite.orbitalElements.eccentricity,
            energy: satellite.energy,
            timestamp: new Date().toISOString()
        };
        
        this.orbitRecords.push(record);
        
        try {
            localStorage.setItem('tidalForceOrbitRecords', JSON.stringify(this.orbitRecords));
        } catch (e) {
            console.log('记录保存失败');
        }
    }
    
    drawStars() {
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        for (let i = 0; i < 100; i++) {
            const x = (i * 137.5) % this.canvas.width;
            const y = (i * 97.3) % this.canvas.height;
            const size = (i % 3) + 1;
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    drawTargetOrbit() {
        const radius = this.targetOrbitRadius * SCALE;
        this.ctx.strokeStyle = 'rgba(74, 222, 128, 0.3)';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([10, 10]);
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, radius, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
    }
    
    drawCelestialBody(body) {
        const x = this.centerX + body.position.x * SCALE / 1000;
        const y = this.centerY + body.position.y * SCALE / 1000;
        const radius = Math.max(10, body.radius * SCALE / 100);
        
        const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius * 2);
        gradient.addColorStop(0, body.color);
        gradient.addColorStop(0.5, body.color + '80');
        gradient.addColorStop(1, 'transparent');
        
        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius * 2, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.fillStyle = body.color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, radius, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.fillStyle = '#fff';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        const name = body.name === 'earth' ? '地球' : '月球';
        this.ctx.fillText(name, x, y + radius + 20);
    }
    
    drawSatellite(satellite) {
        const x = this.centerX + satellite.position.x * SCALE / 1000;
        const y = this.centerY + satellite.position.y * SCALE / 1000;
        
        if (satellite.trail.length > 1) {
            this.ctx.strokeStyle = 'rgba(255, 215, 0, 0.3)';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            satellite.trail.forEach((point, i) => {
                const tx = this.centerX + point.x * SCALE / 1000;
                const ty = this.centerY + point.y * SCALE / 1000;
                if (i === 0) {
                    this.ctx.moveTo(tx, ty);
                } else {
                    this.ctx.lineTo(tx, ty);
                }
            });
            this.ctx.stroke();
        }
        
        this.ctx.fillStyle = satellite.color;
        this.ctx.shadowColor = satellite.color;
        this.ctx.shadowBlur = 10;
        this.ctx.beginPath();
        this.ctx.arc(x, y, satellite.radius, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.shadowBlur = 0;
        
        this.ctx.strokeStyle = '#aaa';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.moveTo(x - 15, y);
        this.ctx.lineTo(x + 15, y);
        this.ctx.stroke();
    }
    
    drawForceField() {
        const earth = this.physics.getEarth();
        const moon = this.physics.getMoon();
        if (!earth || !moon) return;
        
        const ex = this.centerX + earth.position.x * SCALE / 1000;
        const ey = this.centerY + earth.position.y * SCALE / 1000;
        const mx = this.centerX + moon.position.x * SCALE / 1000;
        const my = this.centerY + moon.position.y * SCALE / 1000;
        
        const gradient = this.ctx.createRadialGradient(ex, ey, 50, (ex + mx) / 2, (ey + my) / 2, 300);
        gradient.addColorStop(0, 'rgba(74, 144, 217, 0.1)');
        gradient.addColorStop(0.5, 'rgba(200, 200, 200, 0.05)');
        gradient.addColorStop(1, 'transparent');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    
    animate(currentTime = 0) {
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;
        
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawStars();
        this.drawForceField();
        this.drawTargetOrbit();
        
        this.physics.bodies.forEach(body => this.drawCelestialBody(body));
        this.physics.satellites.forEach(sat => this.drawSatellite(sat));
        
        if (!this.isPaused) {
            this.physics.update();
            this.simulationTime += deltaTime;
            
            this.physics.satellites.forEach(satellite => {
                if (this.adaptiveSampler.shouldSample(this.simulationTime, satellite, this.physics.forceCalculator, this.physics.bodies)) {
                    this.saveAdaptiveRecord(satellite);
                }
            });
            
            if (currentTime - this.lastBackendSendTime > this.backendSendInterval) {
                this.sendRecordsToBackend();
                this.lastBackendSendTime = currentTime;
            }
            
            this.checkScoring();
        }
        
        if (Math.floor(currentTime / 100) !== Math.floor((currentTime - deltaTime) / 100)) {
            this.updateUI();
        }
        
        requestAnimationFrame((t) => this.animate(t));
    }
    
    saveAdaptiveRecord(satellite) {
        const record = {
            id: Date.now() + Math.random(),
            timestamp: Date.now(),
            simulationTime: this.simulationTime,
            position: {
                x: satellite.position.x,
                y: satellite.position.y
            },
            velocity: {
                x: satellite.velocity.x,
                y: satellite.velocity.y
            },
            semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
            eccentricity: satellite.orbitalElements.eccentricity,
            trueAnomaly: satellite.orbitalElements.trueAnomaly,
            energy: satellite.energy,
            angularMomentum: satellite.angularMomentum,
            isAdaptiveSample: true
        };
        
        this.backendRecords.push(record);
    }
    
    async sendRecordsToBackend() {
        if (this.backendRecords.length === 0) return;
        
        const recordsToSend = [...this.backendRecords];
        this.backendRecords = [];
        
        try {
            const response = await fetch('/api/orbit-records/batch', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    records: recordsToSend,
                    batchSize: recordsToSend.length,
                    timestamp: Date.now()
                })
            });
            
            if (!response.ok) {
                throw new Error('批量发送失败');
            }
        } catch (e) {
            console.log('批量发送记录失败，尝试逐个发送:', e.message);
            try {
                for (const record of recordsToSend) {
                    await fetch('/api/orbit-records', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(record)
                    });
                }
            } catch (e2) {
                console.log('逐个发送也失败，已缓存记录');
                this.backendRecords = [...recordsToSend, ...this.backendRecords];
            }
        }
    }
}

window.addEventListener('load', () => {
    new Game();
});
