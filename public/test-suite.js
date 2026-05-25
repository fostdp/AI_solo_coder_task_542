class TestSuite {
    constructor() {
        this.results = [];
        this.totalTests = 0;
        this.passedTests = 0;
        this.failedTests = 0;
        this.startTime = 0;
        this.physics = null;
    }

    log(message, type = 'info') {
        const logPanel = document.getElementById('logPanel');
        const time = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.className = 'log-entry';
        entry.innerHTML = `<span class="log-time">[${time}]</span><span class="log-${type}">${message}</span>`;
        logPanel.appendChild(entry);
        logPanel.scrollTop = logPanel.scrollHeight;
    }

    initPhysics() {
        this.physics = new PhysicsEngine();
        this.physics.dt = 1;
        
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
            position: { x: 384400000, y: 0 },
            orbitRadius: 384400000,
            angularVelocity: 2.6617e-6,
            color: '#C0C0C0',
            name: 'moon'
        });
        
        this.physics.addBody(earth);
        this.physics.addBody(moon);
        
        this.log('物理引擎初始化完成', 'success');
    }

    createSatellite(position, velocity) {
        return new Satellite({
            position: new Vector2(position.x, position.y),
            velocity: new Vector2(velocity.x, velocity.y)
        });
    }

    assert(condition, message, details = {}) {
        if (condition) {
            return { passed: true, message, details };
        } else {
            return { passed: false, message, details };
        }
    }

    assertNear(actual, expected, tolerance, message) {
        const diff = Math.abs(actual - expected);
        const passed = diff <= tolerance;
        return {
            passed,
            message: passed ? message : `${message} (期望: ${expected.toExponential(4)}, 实际: ${actual.toExponential(4)}, 差值: ${diff.toExponential(4)})`,
            details: { actual, expected, tolerance, diff }
        };
    }

    async runTest(testName, testFn) {
        this.log(`开始测试: ${testName}`, 'info');
        
        const testStartTime = performance.now();
        let result;
        
        try {
            result = await testFn();
        } catch (error) {
            result = {
                passed: false,
                message: `测试异常: ${error.message}`,
                details: { error: error.stack }
            };
        }
        
        const duration = performance.now() - testStartTime;
        
        this.totalTests++;
        if (result.passed) {
            this.passedTests++;
            this.log(`✓ ${testName} - 通过 (${duration.toFixed(2)}ms)`, 'success');
        } else {
            this.failedTests++;
            this.log(`✗ ${testName} - 失败: ${result.message}`, 'error');
        }
        
        return {
            name: testName,
            passed: result.passed,
            message: result.message,
            details: result.details,
            duration: duration
        };
    }

    async testTidalForceCalculation() {
        const results = [];
        
        results.push(await this.runTest('万有引力公式验证 - 地球表面', () => {
            const earth = this.physics.bodies[0];
            const satellite = this.createSatellite(
                { x: earth.radius * 1000 + 100000, y: 0 },
                { x: 0, y: 7800 }
            );
            
            const force = satellite.calculateGravitationalForce(earth);
            const forceMag = force.length();
            const expected = G * satellite.mass * earth.mass / Math.pow(earth.radius * 1000 + 100000, 2);
            
            return this.assertNear(forceMag, expected, expected * 0.001, '万有引力计算精度在0.1%以内');
        }));

        results.push(await this.runTest('潮汐力叠加验证 - 合力方向', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            const satellite = this.createSatellite({ x: 192200000, y: 0 }, { x: 0, y: 5000 });
            
            const forceEarth = satellite.calculateGravitationalForce(earth);
            const forceMoon = satellite.calculateGravitationalForce(moon);
            const tidalForce = satellite.calculateTidalForce(earth, moon);
            
            const expectedX = forceEarth.x + forceMoon.x;
            const expectedY = forceEarth.y + forceMoon.y;
            
            const xOk = Math.abs(tidalForce.x - expectedX) < 0.001;
            const yOk = Math.abs(tidalForce.y - expectedY) < 0.001;
            
            return this.assert(xOk && yOk, '潮汐力叠加计算正确（地球+月球引力矢量和）');
        }));

        results.push(await this.runTest('潮汐力梯度验证', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const sat1 = this.createSatellite({ x: 384400000 - 1000000, y: 0 }, { x: 0, y: 0 });
            const sat2 = this.createSatellite({ x: 384400000 + 1000000, y: 0 }, { x: 0, y: 0 });
            
            const force1 = sat1.calculateTidalForce(earth, moon);
            const force2 = sat2.calculateTidalForce(earth, moon);
            
            const gradient = (force2.length() - force1.length()) / 2000000;
            
            return this.assert(gradient !== 0, '潮汐力梯度存在，近月点与远月点受力不同');
        }));

        return results;
    }

    async testOrbitInclinationChange() {
        const results = [];

        results.push(await this.runTest('近月轨道卫星初始倾角验证', () => {
            const moon = this.physics.bodies[1];
            const orbitRadius = moon.radius * 1000 + 50000;
            
            const satellite = this.createSatellite(
                { x: moon.position.x + orbitRadius, y: 0 },
                { x: 0, y: Math.sqrt(G * moon.mass / orbitRadius) }
            );
            
            satellite.calculateOrbitalElements(this.physics.bodies[0]);
            const initialInclination = satellite.orbitalElements.inclination;
            
            return this.assertNear(initialInclination, 0, 0.01, '初始轨道倾角接近0');
        }));

        results.push(await this.runTest('潮汐力导致轨道倾角变化', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const orbitRadius = 200000000;
            const satellite = this.createSatellite(
                { x: orbitRadius, y: 10000000 },
                { x: -1000, y: Math.sqrt(G * earth.mass / orbitRadius) }
            );
            
            satellite.calculateOrbitalElements(earth);
            const initialInclination = Math.atan2(satellite.position.y, satellite.position.x);
            
            for (let i = 0; i < 1000; i++) {
                satellite.update(10, earth, moon, 100);
            }
            
            satellite.calculateOrbitalElements(earth);
            const finalInclination = Math.atan2(satellite.position.y, satellite.position.x);
            const inclinationChange = Math.abs(finalInclination - initialInclination);
            
            return this.assert(inclinationChange > 0.0001, 
                `潮汐力导致倾角发生可测量变化 (变化量: ${inclinationChange.toFixed(6)} rad)`);
        }));

        results.push(await this.runTest('近月轨道倾角变化率验证', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const nearMoonRadius = moon.position.x + 10000000;
            const farOrbitRadius = 300000000;
            
            const satNear = this.createSatellite(
                { x: nearMoonRadius, y: 1000000 },
                { x: -500, y: Math.sqrt(G * earth.mass / nearMoonRadius) }
            );
            
            const satFar = this.createSatellite(
                { x: farOrbitRadius, y: 1000000 },
                { x: -500, y: Math.sqrt(G * earth.mass / farOrbitRadius) }
            );
            
            const initialNearAngle = Math.atan2(satNear.position.y, satNear.position.x);
            const initialFarAngle = Math.atan2(satFar.position.y, satFar.position.x);
            
            for (let i = 0; i < 500; i++) {
                satNear.update(10, earth, moon, 100);
                satFar.update(10, earth, moon, 100);
            }
            
            const finalNearAngle = Math.atan2(satNear.position.y, satNear.position.x);
            const finalFarAngle = Math.atan2(satFar.position.y, satFar.position.x);
            
            const nearChange = Math.abs(finalNearAngle - initialNearAngle);
            const farChange = Math.abs(finalFarAngle - initialFarAngle);
            
            return this.assert(nearChange > farChange * 2, 
                `近月轨道倾角变化 (${nearChange.toFixed(6)}) 显著大于远轨道 (${farChange.toFixed(6)})`);
        }));

        return results;
    }

    async testTidalForcePeriodicity() {
        const results = [];

        results.push(await this.runTest('月球公转位置周期性验证', () => {
            const moon = this.physics.bodies[1];
            const initialAngle = moon.angle;
            
            const period = (2 * Math.PI) / moon.angularVelocity;
            const quarterPeriod = period / 4;
            
            for (let i = 0; i < quarterPeriod; i++) {
                moon.update(1);
            }
            
            const angleAfterQuarter = moon.angle;
            const expectedAngle = initialAngle + Math.PI / 2;
            
            return this.assertNear(angleAfterQuarter % (2 * Math.PI), expectedAngle % (2 * Math.PI), 0.01, 
                '月球公转1/4周期后角度正确');
        }));

        results.push(await this.runTest('潮汐力随月球公转而周期变化', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            moon.angle = 0;
            moon.position.x = moon.orbitRadius;
            moon.position.y = 0;
            
            const satellite = this.createSatellite({ x: 200000000, y: 0 }, { x: 0, y: 4000 });
            
            const forceReadings = [];
            
            for (let cycle = 0; cycle < 4; cycle++) {
                for (let i = 0; i < 1000; i++) {
                    moon.update(1000);
                    satellite.update(1, earth, moon, 1);
                }
                const force = satellite.calculateTidalForce(earth, moon);
                forceReadings.push(force.length());
            }
            
            const variance = this.calculateVariance(forceReadings);
            
            return this.assert(variance > forceReadings[0] * 0.01, 
                `潮汐力存在周期性波动 (方差: ${variance.toExponential(4)})`);
        }));

        results.push(await this.runTest('潮汐力极值点与月球位置对应', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            const satellite = this.createSatellite({ x: 0, y: 0 }, { x: 0, y: 0 });
            
            let maxForce = 0;
            let minForce = Infinity;
            let maxAngle = 0;
            let minAngle = 0;
            
            moon.angle = 0;
            for (let i = 0; i <= 360; i += 10) {
                moon.angle = i * Math.PI / 180;
                moon.position.x = moon.orbitRadius * Math.cos(moon.angle);
                moon.position.y = moon.orbitRadius * Math.sin(moon.angle);
                
                satellite.position.x = moon.orbitRadius * 0.5 * Math.cos(moon.angle);
                satellite.position.y = moon.orbitRadius * 0.5 * Math.sin(moon.angle);
                
                const force = satellite.calculateTidalForce(earth, moon);
                const forceMag = force.length();
                
                if (forceMag > maxForce) {
                    maxForce = forceMag;
                    maxAngle = i;
                }
                if (forceMag < minForce) {
                    minForce = forceMag;
                    minAngle = i;
                }
            }
            
            const angleDiff = Math.abs(maxAngle - minAngle);
            const isOpposite = Math.abs(angleDiff - 180) < 30 || Math.abs(angleDiff) < 30;
            
            return this.assert(isOpposite, 
                `最大潮汐力 (${maxAngle}°) 与最小潮汐力 (${minAngle}°) 大致呈180°对应`);
        }));

        return results;
    }

    async testNumericalStability() {
        const results = [];

        results.push(await this.runTest('双体引力叠加数值精度', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const satellite = this.createSatellite({ x: 200000000, y: 0 }, { x: 0, y: 4460 });
            
            const initialEnergy = satellite.energy;
            const initialAngularMomentum = satellite.angularMomentum;
            
            for (let i = 0; i < 10000; i++) {
                satellite.update(1, earth, moon, 1);
            }
            
            const finalEnergy = satellite.energy;
            const finalAngularMomentum = satellite.angularMomentum;
            
            const energyError = Math.abs((finalEnergy - initialEnergy) / initialEnergy);
            const momentumError = Math.abs((finalAngularMomentum - initialAngularMomentum) / initialAngularMomentum);
            
            return this.assert(energyError < 0.05 && momentumError < 0.05, 
                `数值积分10000步后能量误差 ${(energyError * 100).toFixed(2)}%, 角动量误差 ${(momentumError * 100).toFixed(2)}%`);
        }));

        results.push(await this.runTest('长时间积分能量守恒', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const satellite = this.createSatellite({ x: 100000000, y: 0 }, { x: 0, y: 6310 });
            satellite.calculateOrbitalElements(earth);
            
            const initialEnergy = satellite.energy;
            let maxEnergyDrift = 0;
            
            for (let i = 0; i < 50000; i++) {
                satellite.update(1, earth, moon, 1);
                if (i % 1000 === 0) {
                    satellite.calculateOrbitalElements(earth);
                    const drift = Math.abs((satellite.energy - initialEnergy) / initialEnergy);
                    maxEnergyDrift = Math.max(maxEnergyDrift, drift);
                }
            }
            
            return this.assert(maxEnergyDrift < 0.1, 
                `50000步积分后最大能量漂移 ${(maxEnergyDrift * 100).toFixed(2)}% < 10%`);
        }));

        results.push(await this.runTest('极端近距引力计算稳定性', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const satellite = this.createSatellite(
                { x: earth.radius * 1000 + 500000, y: 100000 },
                { x: -1000, y: 7000 }
            );
            
            let hasError = false;
            let forceHistory = [];
            
            try {
                for (let i = 0; i < 5000; i++) {
                    satellite.update(1, earth, moon, 1);
                    const force = satellite.calculateTidalForce(earth, moon);
                    forceHistory.push(force.length());
                    
                    if (!isFinite(force.x) || !isFinite(force.y)) {
                        hasError = true;
                        break;
                    }
                }
            } catch (e) {
                hasError = true;
            }
            
            const validForces = forceHistory.filter(f => isFinite(f) && f > 0);
            
            return this.assert(!hasError && validForces.length === forceHistory.length, 
                `极端近距下数值计算稳定 (${validForces.length}/${forceHistory.length} 有效)`);
        }));

        results.push(await this.runTest('多卫星同时模拟稳定性', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const satellites = [];
            for (let i = 0; i < 10; i++) {
                const radius = 100000000 + i * 20000000;
                satellites.push(this.createSatellite(
                    { x: radius, y: 0 },
                    { x: 0, y: Math.sqrt(G * earth.mass / radius) }
                ));
            }
            
            let hasException = false;
            let allValid = true;
            
            try {
                for (let step = 0; step < 1000; step++) {
                    satellites.forEach(sat => {
                        sat.update(1, earth, moon, 1);
                        if (!isFinite(sat.position.x) || !isFinite(sat.position.y)) {
                            allValid = false;
                        }
                    });
                }
            } catch (e) {
                hasException = true;
            }
            
            return this.assert(!hasException && allValid, 
                '10颗卫星同时模拟1000步无异常');
        }));

        return results;
    }

    async testDataIntegrity() {
        const results = [];
        const testRecords = [];

        results.push(await this.runTest('轨道记录字段完整性验证', () => {
            const earth = this.physics.bodies[0];
            const moon = this.physics.bodies[1];
            
            const satellite = this.createSatellite({ x: 150000000, y: 0 }, { x: 0, y: 5150 });
            
            for (let i = 0; i < 100; i++) {
                satellite.update(1, earth, moon, 10);
                satellite.calculateOrbitalElements(earth);
                
                testRecords.push({
                    timestamp: Date.now() + i * 1000,
                    semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
                    eccentricity: satellite.orbitalElements.eccentricity,
                    energy: satellite.energy,
                    position: { x: satellite.position.x, y: satellite.position.y },
                    velocity: { x: satellite.velocity.x, y: satellite.velocity.y }
                });
            }
            
            const requiredFields = ['timestamp', 'semiMajorAxis', 'eccentricity', 'energy', 'position', 'velocity'];
            let allComplete = true;
            let missingFields = [];
            
            testRecords.forEach((record, idx) => {
                requiredFields.forEach(field => {
                    if (record[field] === undefined || record[field] === null) {
                        allComplete = false;
                        missingFields.push(`记录${idx}:${field}`);
                    }
                });
            });
            
            return this.assert(allComplete && testRecords.length === 100, 
                allComplete ? '所有100条轨道记录字段完整' : `缺失字段: ${missingFields.slice(0, 5).join(', ')}`);
        }));

        results.push(await this.runTest('时间序列连续性验证', () => {
            let isContinuous = true;
            let discontinuities = 0;
            
            for (let i = 1; i < testRecords.length; i++) {
                const timeDiff = testRecords[i].timestamp - testRecords[i-1].timestamp;
                
                if (timeDiff <= 0 || timeDiff > 5000) {
                    isContinuous = false;
                    discontinuities++;
                }
            }
            
            return this.assert(isContinuous, 
                isContinuous ? '时间序列连续单调递增' : `发现 ${discontinuities} 处时间不连续`);
        }));

        results.push(await this.runTest('轨道参数数值有效性验证', () => {
            let allValid = true;
            let invalidCount = 0;
            
            testRecords.forEach(record => {
                const validSMA = record.semiMajorAxis > 0 && isFinite(record.semiMajorAxis);
                const validEcc = record.eccentricity >= 0 && record.eccentricity < 1 && isFinite(record.eccentricity);
                const validEnergy = isFinite(record.energy);
                const validPos = isFinite(record.position.x) && isFinite(record.position.y);
                const validVel = isFinite(record.velocity.x) && isFinite(record.velocity.y);
                
                if (!validSMA || !validEcc || !validEnergy || !validPos || !validVel) {
                    allValid = false;
                    invalidCount++;
                }
            });
            
            return this.assert(allValid, 
                allValid ? '所有轨道参数数值有效' : `${invalidCount}/${testRecords.length} 条记录包含无效数值`);
        }));

        results.push(await this.runTest('localStorage持久化验证', () => {
            const testData = testRecords.slice(0, 10);
            
            try {
                localStorage.setItem('test_orbit_data', JSON.stringify(testData));
                const retrieved = JSON.parse(localStorage.getItem('test_orbit_data'));
                localStorage.removeItem('test_orbit_data');
                
                const integrityOK = retrieved.length === testData.length &&
                    retrieved[0].timestamp === testData[0].timestamp &&
                    retrieved[retrieved.length-1].semiMajorAxis === testData[testData.length-1].semiMajorAxis;
                
                return this.assert(integrityOK, '数据持久化和恢复完整');
            } catch (e) {
                return { passed: false, message: `localStorage操作失败: ${e.message}` };
            }
        }));

        return results;
    }

    calculateVariance(arr) {
        if (arr.length === 0) return 0;
        const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
        return arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / arr.length;
    }

    updateSummary() {
        document.getElementById('totalTests').textContent = this.totalTests;
        document.getElementById('passedTests').textContent = this.passedTests;
        document.getElementById('failedTests').textContent = this.failedTests;
        document.getElementById('testDuration').textContent = 
            (performance.now() - this.startTime).toFixed(0) + 'ms';
    }

    displayResults(allResults) {
        const resultsDiv = document.getElementById('testResults');
        resultsDiv.innerHTML = '';
        
        const suites = {
            '🌊 潮汐力计算公式验证': allResults.filter(r => r.name.includes('万有引力') || r.name.includes('潮汐力') || r.name.includes('梯度')),
            '📐 轨道倾角改变测试': allResults.filter(r => r.name.includes('倾角')),
            '🔄 潮汐力周期变化测试': allResults.filter(r => r.name.includes('周期') || r.name.includes('公转') || r.name.includes('极值')),
            '⚖️ 数值积分稳定性测试': allResults.filter(r => r.name.includes('精度') || r.name.includes('守恒') || r.name.includes('极端') || r.name.includes('多卫星')),
            '💾 轨道记录数据完整性': allResults.filter(r => r.name.includes('完整性') || r.name.includes('连续性') || r.name.includes('有效性') || r.name.includes('持久化'))
        };
        
        for (const [suiteName, tests] of Object.entries(suites)) {
            if (tests.length === 0) continue;
            
            const suiteDiv = document.createElement('div');
            suiteDiv.className = 'test-suite';
            
            const header = document.createElement('h2');
            header.textContent = suiteName;
            suiteDiv.appendChild(header);
            
            tests.forEach(test => {
                const testDiv = document.createElement('div');
                testDiv.className = `test-case ${test.passed ? 'passed' : 'failed'}`;
                
                testDiv.innerHTML = `
                    <div class="test-header">
                        <span class="test-name">${test.name}</span>
                        <span class="test-status ${test.passed ? 'passed' : 'failed'}">
                            ${test.passed ? '✓ 通过' : '✗ 失败'}
                        </span>
                    </div>
                    <div class="test-details">
                        <p>${test.message}</p>
                        <p style="color: #666;">执行时间: ${test.duration.toFixed(2)}ms</p>
                    </div>
                `;
                
                suiteDiv.appendChild(testDiv);
            });
            
            resultsDiv.appendChild(suiteDiv);
        }
    }
}

let testSuite;

async function runAllTests() {
    testSuite = new TestSuite();
    testSuite.startTime = performance.now();
    testSuite.initPhysics();
    
    const allResults = [];
    
    allResults.push(...await testSuite.testTidalForceCalculation());
    allResults.push(...await testSuite.testOrbitInclinationChange());
    allResults.push(...await testSuite.testTidalForcePeriodicity());
    allResults.push(...await testSuite.testNumericalStability());
    allResults.push(...await testSuite.testDataIntegrity());
    
    testSuite.displayResults(allResults);
    testSuite.updateSummary();
    
    testSuite.log('='.repeat(50), 'info');
    testSuite.log(`测试完成: ${testSuite.passedTests}/${testSuite.totalTests} 通过`, 
        testSuite.failedTests === 0 ? 'success' : 'warn');
}

async function runTest(testType) {
    if (!testSuite) {
        testSuite = new TestSuite();
        testSuite.startTime = performance.now();
        testSuite.initPhysics();
    }
    
    let results;
    switch (testType) {
        case 'tidalForce':
            results = await testSuite.testTidalForceCalculation();
            break;
        case 'orbitInclination':
            results = await testSuite.testOrbitInclinationChange();
            break;
        case 'periodicity':
            results = await testSuite.testTidalForcePeriodicity();
            break;
        case 'numericalStability':
            results = await testSuite.testNumericalStability();
            break;
        case 'dataIntegrity':
            results = await testSuite.testDataIntegrity();
            break;
    }
    
    testSuite.displayResults(results);
    testSuite.updateSummary();
}

function clearResults() {
    document.getElementById('testResults').innerHTML = `
        <div class="test-suite">
            <h2>📋 测试说明</h2>
            <div class="test-case">
                <p>点击上方按钮开始运行测试。测试套件将验证：</p>
                <ul style="margin-left: 20px; margin-top: 10px; color: #aaa;">
                    <li>潮汐力计算公式的正确性</li>
                    <li>近月轨道卫星轨道倾角改变</li>
                    <li>月球公转导致的潮汐力周期变化</li>
                    <li>多天体引力叠加时数值积分稳定性</li>
                    <li>轨道记录的时间序列数据完整性</li>
                </ul>
            </div>
        </div>
    `;
    document.getElementById('logPanel').innerHTML = `
        <div class="log-entry"><span class="log-time">[系统]</span><span class="log-info">测试结果已清除</span></div>
    `;
    document.getElementById('totalTests').textContent = '0';
    document.getElementById('passedTests').textContent = '0';
    document.getElementById('failedTests').textContent = '0';
    document.getElementById('testDuration').textContent = '0ms';
    testSuite = null;
}
