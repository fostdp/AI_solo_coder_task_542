const G = 6.674e-11;
const SOFTENING_FACTOR = 100000;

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
    lengthSquared() { return this.x * this.x + this.y * this.y; }
    normalize() {
        const len = this.length();
        return len > 0 ? this.div(len) : new Vector2();
    }
    dot(v) { return this.x * v.x + this.y * v.y; }
    distance(v) { return Math.sqrt(Math.pow(this.x - v.x, 2) + Math.pow(this.y - v.y, 2)); }
    distanceSquared(v) { return Math.pow(this.x - v.x, 2) + Math.pow(this.y - v.y, 2); }
    clone() { return new Vector2(this.x, this.y); }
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

class GravityForceCalculator {
    static calculateGravitationalAcceleration(position, body) {
        const rSquared = position.distanceSquared(body.position);
        const softenedRSquared = rSquared + SOFTENING_FACTOR * SOFTENING_FACTOR;
        
        const direction = body.position.sub(position).normalize();
        const magnitude = (G * body.mass) / softenedRSquared;
        return direction.mul(magnitude);
    }
    
    static calculateTotalAcceleration(position, celestialBodies) {
        let totalAcceleration = new Vector2(0, 0);
        
        for (const body of celestialBodies) {
            const acceleration = this.calculateGravitationalAcceleration(position, body);
            totalAcceleration = totalAcceleration.add(acceleration);
        }
        
        return totalAcceleration;
    }
}

class OrbitIntegrator {
    static rk4Step(satellite, celestialBodies, dt, timeScale) {
        const totalDt = dt * timeScale;
        
        const k1v = GravityForceCalculator.calculateTotalAcceleration(satellite.position, celestialBodies);
        const k1p = satellite.velocity.clone();
        
        const midPos1 = satellite.position.add(k1p.mul(totalDt * 0.5));
        const midVel1 = satellite.velocity.add(k1v.mul(totalDt * 0.5));
        const k2v = GravityForceCalculator.calculateTotalAcceleration(midPos1, celestialBodies);
        const k2p = midVel1;
        
        const midPos2 = satellite.position.add(k2p.mul(totalDt * 0.5));
        const midVel2 = satellite.velocity.add(k2v.mul(totalDt * 0.5));
        const k3v = GravityForceCalculator.calculateTotalAcceleration(midPos2, celestialBodies);
        const k3p = midVel2;
        
        const endPos = satellite.position.add(k3p.mul(totalDt));
        const endVel = satellite.velocity.add(k3v.mul(totalDt));
        const k4v = GravityForceCalculator.calculateTotalAcceleration(endPos, celestialBodies);
        const k4p = endVel;
        
        const dp = k1p.add(k2p.mul(2)).add(k3p.mul(2)).add(k4p).mul(totalDt / 6);
        const dv = k1v.add(k2v.mul(2)).add(k3v.mul(2)).add(k4v).mul(totalDt / 6);
        
        return { dp, dv };
    }
    
    static eulerStep(satellite, celestialBodies, dt, timeScale) {
        const totalDt = dt * timeScale;
        const acceleration = GravityForceCalculator.calculateTotalAcceleration(satellite.position, celestialBodies);
        
        const dv = acceleration.mul(totalDt);
        const dp = satellite.velocity.add(dv).mul(totalDt);
        
        return { dp, dv };
    }
}

class Satellite {
    constructor(config) {
        this.position = config.position.clone ? config.position.clone() : new Vector2(config.position.x, config.position.y);
        this.velocity = config.velocity.clone ? config.velocity.clone() : new Vector2(config.velocity.x, config.velocity.y);
        this.mass = 1000;
        this.orbitalElements = {
            semiMajorAxis: 0,
            eccentricity: 0,
            trueAnomaly: 0
        };
        this.energy = 0;
        this.angularMomentum = 0;
        this.initialPosition = this.position.clone();
        this.initialVelocity = this.velocity.clone();
    }
    
    updateRK4(dt, celestialBodies, timeScale) {
        const { dp, dv } = OrbitIntegrator.rk4Step(this, celestialBodies, dt, timeScale);
        this.position = this.position.add(dp);
        this.velocity = this.velocity.add(dv);
        this.calculateOrbitalElements(celestialBodies[0]);
    }
    
    updateEuler(dt, celestialBodies, timeScale) {
        const { dp, dv } = OrbitIntegrator.eulerStep(this, celestialBodies, dt, timeScale);
        this.position = this.position.add(dp);
        this.velocity = this.velocity.add(dv);
        this.calculateOrbitalElements(celestialBodies[0]);
    }
    
    calculateOrbitalElements(centralBody) {
        const r = this.position.sub(centralBody.position);
        const v = this.velocity;
        
        const rMag = Math.max(r.length(), SOFTENING_FACTOR);
        const vMag = v.length();
        
        const h = new Vector2(r.x * v.y - r.y * v.x, 0);
        this.angularMomentum = Math.abs(h.x);
        
        const specificEnergy = (vMag * vMag) / 2 - (G * centralBody.mass) / rMag;
        this.energy = Math.max(specificEnergy, -1e10);
        
        if (Math.abs(specificEnergy) > 1e-10) {
            const a = -(G * centralBody.mass) / (2 * specificEnergy);
            this.orbitalElements.semiMajorAxis = Math.max(Math.abs(a), SOFTENING_FACTOR);
        } else {
            this.orbitalElements.semiMajorAxis = rMag;
        }
        
        const eVecNumerator = r.mul(vMag * vMag - G * centralBody.mass / rMag).sub(v.mul(r.dot(v)));
        const eVec = eVecNumerator.div(G * centralBody.mass);
        this.orbitalElements.eccentricity = Math.min(eVec.length(), 0.999);
    }
}

class AdaptiveSampler {
    constructor() {
        this.lastSampleTime = 0;
        this.lastSampleState = null;
        this.minInterval = 2;
        this.maxInterval = 50;
        this.changeThreshold = 100000;
    }
    
    shouldSample(currentTime, satellite) {
        const timeSinceLastSample = currentTime - this.lastSampleTime;
        
        if (timeSinceLastSample < this.minInterval) {
            return false;
        }
        
        if (timeSinceLastSample >= this.maxInterval) {
            this.lastSampleTime = currentTime;
            this.lastSampleState = {
                position: satellite.position.clone(),
                semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
                eccentricity: satellite.orbitalElements.eccentricity
            };
            return true;
        }
        
        if (this.lastSampleState) {
            const posChange = satellite.position.distance(this.lastSampleState.position);
            const eccChange = Math.abs(satellite.orbitalElements.eccentricity - this.lastSampleState.eccentricity);
            const aChange = Math.abs(satellite.orbitalElements.semiMajorAxis - this.lastSampleState.semiMajorAxis);
            
            if (posChange > this.changeThreshold || eccChange > 0.01 || aChange > 1000000) {
                this.lastSampleTime = currentTime;
                this.lastSampleState = {
                    position: satellite.position.clone(),
                    semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
                    eccentricity: satellite.orbitalElements.eccentricity
                };
                return true;
            }
        }
        
        return false;
    }
}

function runBugFixValidation() {
    console.log('\n' + '='.repeat(80));
    console.log('🔧 潮汐力模拟Bug修复验证测试 (模块化架构)');
    console.log('='.repeat(80) + '\n');
    
    let passed = 0;
    let failed = 0;
    const results = [];
    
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
    
    const bodies = [earth, moon];
    
    console.log('📋 测试组1: 引力计算模块 - 软化因子验证');
    console.log('-'.repeat(80));
    
    const satNearMoon = new Satellite({
        position: new Vector2(384400000 + 200000, 0),
        velocity: new Vector2(0, 1000)
    });
    
    const forcesAtDistance = [];
    for (let distance = 1000000; distance >= 1000; distance -= 50000) {
        const testPos = new Vector2(384400000 + distance, 0);
        const force = GravityForceCalculator.calculateGravitationalAcceleration(testPos, moon);
        forcesAtDistance.push({ distance, forceMag: force.length() });
    }
    
    const forceAtVeryClose = forcesAtDistance[forcesAtDistance.length - 1].forceMag;
    const forceAtFar = forcesAtDistance[0].forceMag;
    const forceRatio = forceAtVeryClose / forceAtFar;
    
    const test1a = forceRatio < 10000;
    const test1b = isFinite(forceAtVeryClose) && forceAtVeryClose > 0;
    
    if (test1a) passed++; else failed++;
    if (test1b) passed++; else failed++;
    
    results.push({ test: '近距离力值有界性', passed: test1a, detail: `力比值: ${forceRatio.toFixed(2)}` });
    results.push({ test: '力值有效性', passed: test1b, detail: `最近力: ${forceAtVeryClose.toExponential(2)} m/s²` });
    
    console.log(`  ${test1a ? '✓' : '✗'} 近距离力值有界 - 力比值: ${forceRatio.toFixed(2)} (预期 < 10000)`);
    console.log(`  ${test1b ? '✓' : '✗'} 力值有效有限 - 最近距离力值: ${forceAtVeryClose.toExponential(2)} m/s²`);
    
    let satelliteEjected = false;
    for (let i = 0; i < 1000; i++) {
        moon.update(10);
        satNearMoon.updateRK4(10, bodies, 1);
        
        if (satNearMoon.position.length() > 1e12 || !isFinite(satNearMoon.position.x)) {
            satelliteEjected = true;
            break;
        }
    }
    
    const test1c = !satelliteEjected;
    if (test1c) passed++; else failed++;
    results.push({ test: '近月轨道稳定性', passed: test1c, detail: `最终位置: ${satNearMoon.position.length().toExponential(2)} m` });
    console.log(`  ${test1c ? '✓' : '✗'} 近月轨道稳定 - ${satelliteEjected ? '❌ 卫星被弹飞！' : '✓ 轨道稳定'}`);
    
    console.log('\n📋 测试组2: 轨道积分模块 - RK4精度验证');
    console.log('-'.repeat(80));
    
    const orbitRadius = 200000000;
    const circularSpeed = Math.sqrt(G * earth.mass / orbitRadius) * 0.7;
    
    const satRK4 = new Satellite({
        position: new Vector2(orbitRadius, 0),
        velocity: new Vector2(0, circularSpeed)
    });
    
    const satEuler = new Satellite({
        position: new Vector2(orbitRadius, 0),
        velocity: new Vector2(0, circularSpeed)
    });
    
    satRK4.calculateOrbitalElements(earth);
    satEuler.calculateOrbitalElements(earth);
    
    const initialEnergy = satRK4.energy;
    const steps = 10000;
    
    for (let i = 0; i < steps; i++) {
        satRK4.updateRK4(1, bodies, 1);
        satEuler.updateEuler(1, bodies, 1);
    }
    
    const rk4EnergyError = Math.abs((satRK4.energy - initialEnergy) / initialEnergy) * 100;
    const eulerEnergyError = Math.abs((satEuler.energy - initialEnergy) / initialEnergy) * 100;
    
    const test2a = rk4EnergyError < 1;
    const test2b = rk4EnergyError < eulerEnergyError;
    
    if (test2a) passed++; else failed++;
    if (test2b) passed++; else failed++;
    
    results.push({ test: 'RK4能量守恒精度', passed: test2a, detail: `误差: ${rk4EnergyError.toFixed(4)}%` });
    results.push({ test: 'RK4优于欧拉法', passed: test2b, detail: `RK4: ${rk4EnergyError.toFixed(4)}%, Euler: ${eulerEnergyError.toFixed(4)}%` });
    
    console.log(`  ${test2a ? '✓' : '✗'} RK4能量守恒精度 - 误差: ${rk4EnergyError.toFixed(4)}% (预期 < 1%)`);
    console.log(`  ${test2b ? '✓' : '✗'} RK4精度优于欧拉法 - RK4: ${rk4EnergyError.toFixed(4)}%, Euler: ${eulerEnergyError.toFixed(4)}%`);
    
    const rk4FinalRadius = satRK4.position.length();
    const eulerFinalRadius = satEuler.position.length();
    const rk4RadiusError = Math.abs(rk4FinalRadius - orbitRadius) / orbitRadius * 100;
    const eulerRadiusError = Math.abs(eulerFinalRadius - orbitRadius) / orbitRadius * 100;
    
    const test2c = rk4RadiusError < 5;
    const test2d = rk4RadiusError < eulerRadiusError;
    
    if (test2c) passed++; else failed++;
    if (test2d) passed++; else failed++;
    
    results.push({ test: 'RK4轨道半径精度', passed: test2c, detail: `误差: ${rk4RadiusError.toFixed(2)}%` });
    results.push({ test: 'RK4半径精度优于欧拉', passed: test2d, detail: `RK4: ${rk4RadiusError.toFixed(2)}%, Euler: ${eulerRadiusError.toFixed(2)}%` });
    
    console.log(`  ${test2c ? '✓' : '✗'} RK4轨道半径精度 - 误差: ${rk4RadiusError.toFixed(2)}% (预期 < 5%)`);
    console.log(`  ${test2d ? '✓' : '✗'} RK4半径精度优于欧拉 - RK4: ${rk4RadiusError.toFixed(2)}%, Euler: ${eulerRadiusError.toFixed(2)}%`);
    
    console.log('\n📋 测试组3: 自适应采样模块');
    console.log('-'.repeat(80));
    
    const sampler = new AdaptiveSampler();
    const satForSampling = new Satellite({
        position: new Vector2(orbitRadius, 0),
        velocity: new Vector2(0, circularSpeed * 1.5)
    });
    
    let sampleCount = 0;
    let maxIntervalSamples = 0;
    let lastSampleTime = 0;
    
    for (let t = 0; t < 500; t++) {
        moon.update(1);
        satForSampling.updateRK4(1, bodies, 1);
        satForSampling.calculateOrbitalElements(earth);
        
        if (sampler.shouldSample(t, satForSampling)) {
            sampleCount++;
            const interval = t - lastSampleTime;
            
            if (interval >= sampler.maxInterval - 1) maxIntervalSamples++;
            lastSampleTime = t;
        }
    }
    
    const test3a = sampleCount > 0;
    const test3b = maxIntervalSamples > 0;
    const test3c = sampleCount >= 5 && sampleCount <= 100;
    
    if (test3a) passed++; else failed++;
    if (test3b) passed++; else failed++;
    if (test3c) passed++; else failed++;
    
    results.push({ test: '采样器正常工作', passed: test3a, detail: `采样数: ${sampleCount}` });
    results.push({ test: '最大间隔采样触发', passed: test3b, detail: `最大间隔采样: ${maxIntervalSamples}次` });
    results.push({ test: '采样数量合理', passed: test3c, detail: `总采样数: ${sampleCount}` });
    
    console.log(`  ${test3a ? '✓' : '✗'} 采样器正常工作 - 总采样数: ${sampleCount}`);
    console.log(`  ${test3b ? '✓' : '✗'} 最大间隔采样触发 - ${maxIntervalSamples}次`);
    console.log(`  ${test3c ? '✓' : '✗'} 采样数量在合理范围内`);
    
    console.log('\n📋 测试组4: 突变事件采样灵敏度');
    console.log('-'.repeat(80));
    
    const suddenChangeSat = new Satellite({
        position: new Vector2(orbitRadius, 0),
        velocity: new Vector2(0, circularSpeed)
    });
    
    const sampler2 = new AdaptiveSampler();
    let samplesBeforeChange = 0;
    let samplesAfterChange = 0;
    
    for (let t = 0; t < 200; t++) {
        if (t === 100) {
            suddenChangeSat.velocity = suddenChangeSat.velocity.mul(2);
        }
        
        moon.update(1);
        suddenChangeSat.updateRK4(1, bodies, 1);
        suddenChangeSat.calculateOrbitalElements(earth);
        
        if (sampler2.shouldSample(t, suddenChangeSat)) {
            if (t < 100) samplesBeforeChange++;
            else samplesAfterChange++;
        }
    }
    
    const test4a = samplesAfterChange > samplesBeforeChange;
    
    if (test4a) passed++; else failed++;
    results.push({ test: '突变后采样增加', passed: test4a, detail: `突变前: ${samplesBeforeChange}, 突变后: ${samplesAfterChange}` });
    
    console.log(`  ${test4a ? '✓' : '✗'} 轨道突变后采样密度增加 - 突变前: ${samplesBeforeChange}, 突变后: ${samplesAfterChange}`);
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 修复验证测试汇总');
    console.log('='.repeat(80));
    console.log(`总测试数: ${passed + failed}`);
    console.log(`通过: ${passed} ✓`);
    console.log(`失败: ${failed} ✗`);
    console.log(`通过率: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
    console.log('='.repeat(80));
    
    console.log('\n💡 修复效果总结:');
    console.log('  🌙 Bug1 - 软化因子: ' + (test1a && test1b && test1c ? '✅ 已修复，近月轨道稳定无弹射' : '❌ 需要进一步检查'));
    console.log('  📈 Bug2 - RK4积分: ' + (test2a && test2b && test2c && test2d ? '✅ 已修复，能量守恒精度显著提升' : '❌ 需要进一步检查'));
    console.log('  📝 Bug3 - 自适应采样: ' + (test3a && test3b && test3c && test4a ? '✅ 已修复，突变事件采样增强' : '❌ 需要进一步检查'));
    
    console.log('\n📦 模块化架构:');
    console.log('  🌐 GravityForceCalculator: 统一引力计算核心');
    console.log('  🚀 OrbitIntegrator: 轨道积分器 (RK4 + Euler)');
    console.log('  📡 AdaptiveSampler: 自适应采样器');
    console.log('  🎯 所有模块通过统一接口协作，代码清晰可维护');
    
    console.log('\n' + '='.repeat(80) + '\n');
    
    return { passed, failed, results };
}

runBugFixValidation();
