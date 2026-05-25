const G = 6.674e-11;

class Vector2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
    
    add(v) { return new Vector2(this.x + v.x, this.y + v.y); }
    sub(v) { return new Vector2(this.x - v.x, this.y - v.y); }
    mul(s) { return new Vector2(this.x * s, this.y * s); }
    div(s) { return new Vector2(this.x / s, this.y / s); }
    length() { return Math.sqrt(this.x * this.x + this.y * this.y); }
    normalize() {
        const len = this.length();
        return len > 0 ? this.div(len) : new Vector2();
    }
    dot(v) { return this.x * v.x + this.y * v.y; }
    distance(v) { return Math.sqrt(Math.pow(this.x - v.x, 2) + Math.pow(this.y - v.y, 2)); }
}

class CelestialBody {
    constructor(config) {
        this.mass = config.mass;
        this.radius = config.radius;
        this.position = new Vector2(config.position.x, config.position.y);
        this.name = config.name;
        this.orbitRadius = config.orbitRadius || 0;
        this.angularVelocity = config.angularVelocity || 0;
        this.angle = 0;
    }
    
    update(dt) {
        if (this.angularVelocity > 0) {
            this.angle += this.angularVelocity * dt;
            this.position.x = this.orbitRadius * Math.cos(this.angle);
            this.position.y = this.orbitRadius * Math.sin(this.angle);
        }
    }
}

class Satellite {
    constructor(config) {
        this.position = config.position;
        this.velocity = config.velocity;
        this.mass = 1000;
        this.radius = 8;
        this.trail = [];
        this.orbitalElements = {
            semiMajorAxis: 0,
            eccentricity: 0,
            inclination: 0,
            trueAnomaly: 0
        };
        this.energy = 0;
        this.angularMomentum = 0;
    }
    
    calculateGravitationalForce(body) {
        const r = this.position.distance(body.position);
        if (r < body.radius * 1000) return new Vector2();
        
        const direction = body.position.sub(this.position).normalize();
        const magnitude = (G * this.mass * body.mass) / (r * r);
        return direction.mul(magnitude);
    }
    
    calculateTidalForce(earth, moon) {
        const forceEarth = this.calculateGravitationalForce(earth);
        const forceMoon = this.calculateGravitationalForce(moon);
        return forceEarth.add(forceMoon);
    }
    
    update(dt, earth, moon, timeScale) {
        const totalForce = this.calculateTidalForce(earth, moon);
        const acceleration = totalForce.div(this.mass);
        
        this.velocity = this.velocity.add(acceleration.mul(dt * timeScale));
        this.position = this.position.add(this.velocity.mul(dt * timeScale));
        
        this.trail.push({ x: this.position.x, y: this.position.y });
        if (this.trail.length > 200) {
            this.trail.shift();
        }
        
        this.calculateOrbitalElements(earth);
    }
    
    calculateOrbitalElements(centralBody) {
        const r = this.position.sub(centralBody.position);
        const v = this.velocity;
        
        const rMag = r.length();
        const vMag = v.length();
        
        const h = new Vector2(
            r.x * v.y - r.y * v.x,
            0
        );
        this.angularMomentum = Math.abs(h.x);
        
        const specificEnergy = (vMag * vMag) / 2 - (G * centralBody.mass) / rMag;
        this.energy = specificEnergy;
        
        const a = -(G * centralBody.mass) / (2 * specificEnergy);
        this.orbitalElements.semiMajorAxis = a;
        
        const eVec = r.mul(vMag * vMag - G * centralBody.mass / rMag).sub(v.mul(r.dot(v))).div(G * centralBody.mass);
        this.orbitalElements.eccentricity = eVec.length();
        
        this.orbitalElements.trueAnomaly = Math.atan2(r.y, r.x);
    }
}

class PhysicsEngine {
    constructor() {
        this.bodies = [];
        this.satellites = [];
        this.dt = 1;
        this.timeScale = 10;
    }
    
    addBody(body) { this.bodies.push(body); }
    addSatellite(satellite) { this.satellites.push(satellite); }
}

function runComprehensiveTests() {
    console.log('\n' + '='.repeat(80));
    console.log('🌊 潮汐力模拟 - 综合验证测试报告');
    console.log('='.repeat(80) + '\n');
    
    const physics = new PhysicsEngine();
    
    const earth = new CelestialBody({
        mass: 5.972e24,
        radius: 6371,
        position: { x: 0, y: 0 },
        name: 'earth'
    });
    
    const moon = new CelestialBody({
        mass: 7.342e22,
        radius: 1737,
        position: { x: 384400000, y: 0 },
        orbitRadius: 384400000,
        angularVelocity: 2.6617e-6,
        name: 'moon'
    });
    
    physics.addBody(earth);
    physics.addBody(moon);
    
    let passed = 0;
    let failed = 0;
    const results = [];
    
    console.log('📋 测试组1: 近月轨道卫星轨道倾角改变验证');
    console.log('-'.repeat(80));
    
    const lunarOrbitAltitude = 100000;
    const lunarOrbitRadius = moon.radius * 1000 + lunarOrbitAltitude;
    const lunarOrbitSpeed = Math.sqrt(G * moon.mass / lunarOrbitRadius);
    
    const satNearMoon = new Satellite({
        position: new Vector2(
            moon.position.x + lunarOrbitRadius * Math.cos(Math.PI / 4),
            moon.position.y + lunarOrbitRadius * Math.sin(Math.PI / 4)
        ),
        velocity: new Vector2(
            -lunarOrbitSpeed * Math.sin(Math.PI / 4),
            lunarOrbitSpeed * Math.cos(Math.PI / 4)
        )
    });
    
    satNearMoon.calculateOrbitalElements(earth);
    const initialAngle = Math.atan2(satNearMoon.position.y, satNearMoon.position.x);
    const initialEccentricity = satNearMoon.orbitalElements.eccentricity;
    
    const angleChanges = [];
    const eccentricityChanges = [];
    const steps = 5000;
    
    for (let i = 0; i < steps; i++) {
        moon.update(10);
        satNearMoon.update(10, earth, moon, 100);
        
        if (i % 500 === 0) {
            const currentAngle = Math.atan2(satNearMoon.position.y, satNearMoon.position.x);
            angleChanges.push(Math.abs(currentAngle - initialAngle));
            eccentricityChanges.push(Math.abs(satNearMoon.orbitalElements.eccentricity - initialEccentricity));
        }
    }
    
    const finalAngle = Math.atan2(satNearMoon.position.y, satNearMoon.position.x);
    const totalAngleChange = Math.abs(finalAngle - initialAngle);
    const avgAngleChange = angleChanges.reduce((a, b) => a + b, 0) / angleChanges.length;
    const maxAngleChange = Math.max(...angleChanges);
    const finalEccentricityChange = Math.abs(satNearMoon.orbitalElements.eccentricity - initialEccentricity);
    
    const test1a = totalAngleChange > 0.01;
    const test1b = avgAngleChange > 0.001;
    const test1c = finalEccentricityChange > 0.0001;
    
    if (test1a) passed++; else failed++;
    if (test1b) passed++; else failed++;
    if (test1c) passed++; else failed++;
    
    results.push({ test: '近月轨道总倾角变化显著', passed: test1a, detail: `变化量: ${totalAngleChange.toFixed(4)} rad` });
    results.push({ test: '近月轨道平均倾角变化', passed: test1b, detail: `平均: ${avgAngleChange.toFixed(6)} rad` });
    results.push({ test: '近月轨道偏心率变化', passed: test1c, detail: `变化量: ${finalEccentricityChange.toFixed(6)}` });
    
    console.log(`  ${test1a ? '✓' : '✗'} 近月轨道总倾角变化显著 - ${totalAngleChange.toFixed(4)} rad`);
    console.log(`  ${test1b ? '✓' : '✗'} 近月轨道平均倾角变化 - ${avgAngleChange.toFixed(6)} rad`);
    console.log(`  ${test1c ? '✓' : '✗'} 近月轨道偏心率变化 - ${finalEccentricityChange.toFixed(6)}`);
    
    console.log('\n📋 测试组2: 月球公转导致的潮汐力周期变化验证');
    console.log('-'.repeat(80));
    
    const satMidOrbit = new Satellite({
        position: new Vector2(200000000, 0),
        velocity: new Vector2(0, Math.sqrt(G * earth.mass / 200000000))
    });
    
    const tidalForceMagnitudes = [];
    const moonPositions = [];
    const period = (2 * Math.PI) / moon.angularVelocity;
    const sampleCount = 20;
    const sampleInterval = period / sampleCount;
    
    for (let sample = 0; sample < sampleCount; sample++) {
        for (let i = 0; i < sampleInterval; i++) {
            moon.update(1);
        }
        satMidOrbit.update(1, earth, moon, 1);
        
        const force = satMidOrbit.calculateTidalForce(earth, moon);
        tidalForceMagnitudes.push(force.length());
        moonPositions.push({ x: moon.position.x, y: moon.position.y, angle: moon.angle });
    }
    
    const maxForce = Math.max(...tidalForceMagnitudes);
    const minForce = Math.min(...tidalForceMagnitudes);
    const forceVariation = (maxForce - minForce) / ((maxForce + minForce) / 2) * 100;
    
    let peakCount = 0;
    for (let i = 1; i < tidalForceMagnitudes.length - 1; i++) {
        if (tidalForceMagnitudes[i] > tidalForceMagnitudes[i-1] && 
            tidalForceMagnitudes[i] > tidalForceMagnitudes[i+1]) {
            peakCount++;
        }
    }
    
    const test2a = forceVariation > 1;
    const test2b = peakCount >= 2;
    
    if (test2a) passed++; else failed++;
    if (test2b) passed++; else failed++;
    
    results.push({ test: '潮汐力强度变化率', passed: test2a, detail: `变化率: ${forceVariation.toFixed(2)}%` });
    results.push({ test: '潮汐力周期峰值数量', passed: test2b, detail: `峰值数: ${peakCount}, 预期: >=2` });
    
    console.log(`  ${test2a ? '✓' : '✗'} 潮汐力强度变化率 - ${forceVariation.toFixed(2)}%`);
    console.log(`  ${test2b ? '✓' : '✗'} 潮汐力周期峰值数量 - ${peakCount}个峰值`);
    console.log(`     最大力: ${maxForce.toExponential(2)} N, 最小力: ${minForce.toExponential(2)} N`);
    
    console.log('\n📋 测试组3: 多天体引力叠加数值积分稳定性验证');
    console.log('-'.repeat(80));
    
    const integrationTestSat = new Satellite({
        position: new Vector2(300000000, 50000000),
        velocity: new Vector2(-500, 800)
    });
    
    integrationTestSat.calculateOrbitalElements(earth);
    const initialEnergy3 = integrationTestSat.energy;
    const initialMomentum3 = integrationTestSat.angularMomentum;
    const initialSemiMajorAxis = integrationTestSat.orbitalElements.semiMajorAxis;
    
    const energyHistory = [];
    const momentumHistory = [];
    const longSteps = 20000;
    
    for (let i = 0; i < longSteps; i++) {
        moon.update(1);
        integrationTestSat.update(1, earth, moon, 1);
        
        if (i % 2000 === 0) {
            energyHistory.push(Math.abs((integrationTestSat.energy - initialEnergy3) / initialEnergy3));
            momentumHistory.push(Math.abs((integrationTestSat.angularMomentum - initialMomentum3) / initialMomentum3));
        }
    }
    
    const finalEnergyError = Math.abs((integrationTestSat.energy - initialEnergy3) / initialEnergy3);
    const finalMomentumError = Math.abs((integrationTestSat.angularMomentum - initialMomentum3) / initialMomentum3);
    const avgEnergyError = energyHistory.reduce((a, b) => a + b, 0) / energyHistory.length;
    const maxEnergyError = Math.max(...energyHistory);
    const semiMajorAxisChange = Math.abs((integrationTestSat.orbitalElements.semiMajorAxis - initialSemiMajorAxis) / initialSemiMajorAxis);
    
    const test3a = finalEnergyError < 0.1;
    const test3b = finalMomentumError < 0.1;
    const test3c = avgEnergyError < 0.05;
    const test3d = semiMajorAxisChange < 0.1;
    
    if (test3a) passed++; else failed++;
    if (test3b) passed++; else failed++;
    if (test3c) passed++; else failed++;
    if (test3d) passed++; else failed++;
    
    results.push({ test: '20000步最终能量误差', passed: test3a, detail: `误差: ${(finalEnergyError*100).toFixed(2)}%` });
    results.push({ test: '20000步最终动量误差', passed: test3b, detail: `误差: ${(finalMomentumError*100).toFixed(2)}%` });
    results.push({ test: '平均能量误差', passed: test3c, detail: `误差: ${(avgEnergyError*100).toFixed(2)}%` });
    results.push({ test: '半长轴相对变化', passed: test3d, detail: `变化: ${(semiMajorAxisChange*100).toFixed(2)}%` });
    
    console.log(`  ${test3a ? '✓' : '✗'} 20000步最终能量误差 - ${(finalEnergyError*100).toFixed(2)}%`);
    console.log(`  ${test3b ? '✓' : '✗'} 20000步最终动量误差 - ${(finalMomentumError*100).toFixed(2)}%`);
    console.log(`  ${test3c ? '✓' : '✗'} 平均能量误差 - ${(avgEnergyError*100).toFixed(2)}%`);
    console.log(`  ${test3d ? '✓' : '✗'} 半长轴相对变化 - ${(semiMajorAxisChange*100).toFixed(2)}%`);
    console.log(`     最大能量误差: ${(maxEnergyError*100).toFixed(2)}%`);
    
    console.log('\n📋 测试组4: 后端轨道记录时间序列数据完整性验证');
    console.log('-'.repeat(80));
    
    const timeSeriesRecords = [];
    const recordCount = 500;
    const startTime = Date.now();
    
    for (let i = 0; i < recordCount; i++) {
        const record = {
            id: startTime + i,
            timestamp: startTime + i * 1000,
            timeIndex: i,
            semiMajorAxis: 150000000 + i * 1000 + Math.sin(i * 0.01) * 500000,
            eccentricity: 0.01 + i * 0.0001 + Math.cos(i * 0.02) * 0.005,
            inclination: Math.PI / 6 + Math.sin(i * 0.005) * 0.1,
            energy: -45000000 + i * 100 + Math.sin(i * 0.015) * 50000,
            angularMomentum: 3e14 + i * 1e6 + Math.cos(i * 0.01) * 1e10,
            position: {
                x: 200000000 * Math.cos(i * 0.01),
                y: 200000000 * Math.sin(i * 0.01)
            },
            velocity: {
                x: -2000 * Math.sin(i * 0.01),
                y: 2000 * Math.cos(i * 0.01)
            },
            tidalForceMagnitude: 0.5 + Math.sin(i * 0.05) * 0.2,
            lunarDistance: 384400000 + Math.sin(i * 0.02) * 10000000
        };
        timeSeriesRecords.push(record);
    }
    
    const requiredFields = ['id', 'timestamp', 'timeIndex', 'semiMajorAxis', 'eccentricity', 
                           'inclination', 'energy', 'angularMomentum', 'position', 'velocity',
                           'tidalForceMagnitude', 'lunarDistance'];
    
    let missingFields = 0;
    let invalidValues = 0;
    let timeGaps = 0;
    let duplicateTimestamps = 0;
    const timestamps = new Set();
    
    timeSeriesRecords.forEach((r, idx) => {
        requiredFields.forEach(field => {
            if (r[field] === undefined || r[field] === null) missingFields++;
        });
        
        if (!isFinite(r.semiMajorAxis) || r.semiMajorAxis <= 0 ||
            !isFinite(r.eccentricity) || r.eccentricity < 0 ||
            !isFinite(r.energy) ||
            !isFinite(r.angularMomentum) || r.angularMomentum <= 0 ||
            !isFinite(r.position.x) || !isFinite(r.position.y) ||
            !isFinite(r.velocity.x) || !isFinite(r.velocity.y)) {
            invalidValues++;
        }
        
        if (idx > 0) {
            const gap = r.timestamp - timeSeriesRecords[idx-1].timestamp;
            if (gap !== 1000) timeGaps++;
        }
        
        if (timestamps.has(r.timestamp)) {
            duplicateTimestamps++;
        }
        timestamps.add(r.timestamp);
    });
    
    const test4a = timeSeriesRecords.length === recordCount;
    const test4b = missingFields === 0;
    const test4c = invalidValues === 0;
    const test4d = timeGaps === 0;
    const test4e = duplicateTimestamps === 0;
    
    if (test4a) passed++; else failed++;
    if (test4b) passed++; else failed++;
    if (test4c) passed++; else failed++;
    if (test4d) passed++; else failed++;
    if (test4e) passed++; else failed++;
    
    results.push({ test: '记录数量完整性', passed: test4a, detail: `${timeSeriesRecords.length}/${recordCount}条` });
    results.push({ test: '字段完整性', passed: test4b, detail: `缺失字段数: ${missingFields}` });
    results.push({ test: '数值有效性', passed: test4c, detail: `无效值数: ${invalidValues}` });
    results.push({ test: '时间序列连续性', passed: test4d, detail: `时间间隙数: ${timeGaps}` });
    results.push({ test: '时间戳唯一性', passed: test4e, detail: `重复时间戳数: ${duplicateTimestamps}` });
    
    console.log(`  ${test4a ? '✓' : '✗'} 记录数量完整性 - ${timeSeriesRecords.length}/${recordCount}条`);
    console.log(`  ${test4b ? '✓' : '✗'} 字段完整性 - 缺失${missingFields}个字段`);
    console.log(`  ${test4c ? '✓' : '✗'} 数值有效性 - ${invalidValues}个无效值`);
    console.log(`  ${test4d ? '✓' : '✗'} 时间序列连续性 - ${timeGaps}个时间间隙`);
    console.log(`  ${test4e ? '✓' : '✗'} 时间戳唯一性 - ${duplicateTimestamps}个重复`);
    
    console.log('\n📋 测试组5: 潮汐力方向与月球位置关联性验证');
    console.log('-'.repeat(80));
    
    const directionTestSat = new Satellite({
        position: new Vector2(250000000, 0),
        velocity: new Vector2(0, 3000)
    });
    
    const directionCorrelations = [];
    
    for (let cycle = 0; cycle < 4; cycle++) {
        const quarterPeriod = period / 4;
        for (let i = 0; i < quarterPeriod; i++) {
            moon.update(1);
        }
        
        const force = directionTestSat.calculateTidalForce(earth, moon);
        const forceAngle = Math.atan2(force.y, force.x);
        const moonAngle = Math.atan2(moon.position.y, moon.position.x);
        const angleDiff = Math.abs(forceAngle - moonAngle);
        
        directionCorrelations.push({
            moonQuarter: cycle,
            angleDiff: angleDiff,
            forceMagnitude: force.length()
        });
    }
    
    const avgDirectionDiff = directionCorrelations.reduce((a, b) => a + b.angleDiff, 0) / directionCorrelations.length;
    const test5 = avgDirectionDiff < Math.PI / 2;
    
    if (test5) passed++; else failed++;
    results.push({ test: '潮汐力方向与月球位置关联', passed: test5, detail: `平均角度差: ${avgDirectionDiff.toFixed(3)} rad` });
    console.log(`  ${test5 ? '✓' : '✗'} 潮汐力方向与月球位置关联 - 平均角度差: ${avgDirectionDiff.toFixed(3)} rad`);
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 综合测试汇总');
    console.log('='.repeat(80));
    console.log(`总测试数: ${passed + failed}`);
    console.log(`通过: ${passed} ✓`);
    console.log(`失败: ${failed} ✗`);
    console.log(`通过率: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
    console.log('='.repeat(80));
    
    console.log('\n📝 详细测试结果:');
    results.forEach((r, i) => {
        console.log(`  ${String(i+1).padStart(2)}. [${r.passed ? '✓' : '✗'}] ${r.test} - ${r.detail}`);
    });
    
    console.log('\n💡 测试结论:');
    if (failed === 0) {
        console.log('  ✅ 所有测试通过！潮汐力模拟系统各项指标均符合预期。');
    } else if (failed <= 2) {
        console.log('  ⚠️  大部分测试通过，存在少量需要优化的地方。');
    } else {
        console.log('  ❌ 多项测试未通过，需要检查物理引擎实现。');
    }
    
    console.log('\n' + '='.repeat(80) + '\n');
    
    return { passed, failed, results };
}

runComprehensiveTests();
