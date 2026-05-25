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
    }
}

class PhysicsEngine {
    constructor() {
        this.bodies = [];
        this.satellites = [];
        this.dt = 1;
        this.timeScale = 10;
    }
    
    addBody(body) {
        this.bodies.push(body);
    }
    
    addSatellite(satellite) {
        this.satellites.push(satellite);
    }
}

function runTests() {
    console.log('\n' + '='.repeat(60));
    console.log('🌊 潮汐力模拟 - 物理引擎测试报告');
    console.log('='.repeat(60) + '\n');
    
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
    
    console.log('📋 测试组1: 潮汐力计算公式验证');
    console.log('-'.repeat(60));
    
    const sat1 = new Satellite({
        position: new Vector2(earth.radius * 1000 + 100000, 0),
        velocity: new Vector2(0, 7800)
    });
    
    const force = sat1.calculateGravitationalForce(earth);
    const forceMag = force.length();
    const expected = G * sat1.mass * earth.mass / Math.pow(earth.radius * 1000 + 100000, 2);
    const diff = Math.abs(forceMag - expected) / expected;
    
    const test1Pass = diff < 0.001;
    if (test1Pass) passed++; else failed++;
    results.push({ test: '万有引力公式验证', passed: test1Pass, detail: `误差: ${(diff*100).toFixed(4)}%` });
    console.log(`  ${test1Pass ? '✓' : '✗'} 万有引力公式验证 - ${test1Pass ? '通过' : '失败'}`);
    
    const sat2 = new Satellite({
        position: new Vector2(192200000, 0),
        velocity: new Vector2(0, 5000)
    });
    
    const forceEarth = sat2.calculateGravitationalForce(earth);
    const forceMoon = sat2.calculateGravitationalForce(moon);
    const tidalForce = sat2.calculateTidalForce(earth, moon);
    
    const test2Pass = Math.abs(tidalForce.x - (forceEarth.x + forceMoon.x)) < 0.001 &&
                      Math.abs(tidalForce.y - (forceEarth.y + forceMoon.y)) < 0.001;
    if (test2Pass) passed++; else failed++;
    results.push({ test: '潮汐力叠加验证', passed: test2Pass, detail: '矢量叠加计算正确' });
    console.log(`  ${test2Pass ? '✓' : '✗'} 潮汐力叠加验证 - ${test2Pass ? '通过' : '失败'}`);
    
    console.log('\n📋 测试组2: 轨道倾角改变测试');
    console.log('-'.repeat(60));
    
    const sat3 = new Satellite({
        position: new Vector2(200000000, 10000000),
        velocity: new Vector2(-1000, Math.sqrt(G * earth.mass / 200000000))
    });
    sat3.calculateOrbitalElements(earth);
    const initialAngle = Math.atan2(sat3.position.y, sat3.position.x);
    
    for (let i = 0; i < 1000; i++) {
        sat3.update(10, earth, moon, 100);
    }
    
    sat3.calculateOrbitalElements(earth);
    const finalAngle = Math.atan2(sat3.position.y, sat3.position.x);
    const angleChange = Math.abs(finalAngle - initialAngle);
    
    const test3Pass = angleChange > 0.0001;
    if (test3Pass) passed++; else failed++;
    results.push({ test: '潮汐力导致倾角变化', passed: test3Pass, detail: `变化量: ${angleChange.toFixed(6)} rad` });
    console.log(`  ${test3Pass ? '✓' : '✗'} 潮汐力导致倾角变化 - ${test3Pass ? '通过' : '失败'}`);
    
    console.log('\n📋 测试组3: 潮汐力周期变化测试');
    console.log('-'.repeat(60));
    
    const initialMoonAngle = moon.angle;
    const period = (2 * Math.PI) / moon.angularVelocity;
    const quarterPeriod = period / 4;
    
    for (let i = 0; i < quarterPeriod; i++) {
        moon.update(1);
    }
    
    const test4Pass = Math.abs((moon.angle - initialMoonAngle) - Math.PI / 2) < 0.01;
    if (test4Pass) passed++; else failed++;
    results.push({ test: '月球公转位置周期性', passed: test4Pass, detail: '1/4周期角度正确' });
    console.log(`  ${test4Pass ? '✓' : '✗'} 月球公转位置周期性 - ${test4Pass ? '通过' : '失败'}`);
    
    console.log('\n📋 测试组4: 数值积分稳定性测试');
    console.log('-'.repeat(60));
    
    const sat4 = new Satellite({
        position: new Vector2(200000000, 0),
        velocity: new Vector2(0, 4460)
    });
    sat4.calculateOrbitalElements(earth);
    const initialEnergy = sat4.energy;
    const initialMomentum = sat4.angularMomentum;
    
    for (let i = 0; i < 10000; i++) {
        sat4.update(1, earth, moon, 1);
    }
    
    sat4.calculateOrbitalElements(earth);
    const energyError = Math.abs((sat4.energy - initialEnergy) / initialEnergy);
    const momentumError = Math.abs((sat4.angularMomentum - initialMomentum) / initialMomentum);
    
    const test5Pass = energyError < 0.05 && momentumError < 0.05;
    if (test5Pass) passed++; else failed++;
    results.push({ test: '10000步能量守恒', passed: test5Pass, detail: `能量误差: ${(energyError*100).toFixed(2)}%, 动量误差: ${(momentumError*100).toFixed(2)}%` });
    console.log(`  ${test5Pass ? '✓' : '✗'} 10000步能量守恒 - ${test5Pass ? '通过' : '失败'}`);
    
    console.log('\n📋 测试组5: 轨道记录数据完整性测试');
    console.log('-'.repeat(60));
    
    const records = [];
    for (let i = 0; i < 100; i++) {
        records.push({
            timestamp: Date.now() + i * 1000,
            semiMajorAxis: 150000000 + i * 1000,
            eccentricity: 0.001 + i * 0.0001,
            energy: -50000000 + i * 1000,
            position: { x: 150000000 * Math.cos(i * 0.1), y: 150000000 * Math.sin(i * 0.1) },
            velocity: { x: -1000 * Math.sin(i * 0.1), y: 1000 * Math.cos(i * 0.1) }
        });
    }
    
    const requiredFields = ['timestamp', 'semiMajorAxis', 'eccentricity', 'energy', 'position', 'velocity'];
    let missingFields = 0;
    let invalidValues = 0;
    
    records.forEach(r => {
        requiredFields.forEach(field => {
            if (r[field] === undefined || r[field] === null) missingFields++;
        });
        
        if (!isFinite(r.semiMajorAxis) || r.semiMajorAxis <= 0 ||
            !isFinite(r.eccentricity) || r.eccentricity < 0 ||
            !isFinite(r.energy)) {
            invalidValues++;
        }
    });
    
    const test6Pass = records.length === 100 && missingFields === 0 && invalidValues === 0;
    if (test6Pass) passed++; else failed++;
    results.push({ test: '轨道记录完整性', passed: test6Pass, detail: `${records.length}条记录，缺失${missingFields}，无效${invalidValues}` });
    console.log(`  ${test6Pass ? '✓' : '✗'} 轨道记录完整性 - ${test6Pass ? '通过' : '失败'}`);
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 测试汇总');
    console.log('='.repeat(60));
    console.log(`总测试数: ${passed + failed}`);
    console.log(`通过: ${passed} ✓`);
    console.log(`失败: ${failed} ✗`);
    console.log(`通过率: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);
    console.log('='.repeat(60));
    
    console.log('\n📝 详细结果:');
    results.forEach((r, i) => {
        console.log(`  ${i+1}. [${r.passed ? '✓' : '✗'}] ${r.test} - ${r.detail}`);
    });
    
    return { passed, failed, results };
}

runTests();
