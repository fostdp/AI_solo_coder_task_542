const http = require('http');

const BASE_URL = 'localhost';
const PORT = 3001;

function makeRequest(method, path, data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: BASE_URL,
            port: PORT,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => {
                body += chunk;
            });
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);

        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

async function runBackendAPITests() {
    console.log('\n' + '='.repeat(80));
    console.log('🌐 潮汐力模拟 - 后端API测试报告');
    console.log('='.repeat(80) + '\n');

    let passed = 0;
    let failed = 0;
    const results = [];

    try {
        console.log('📋 测试组1: 天体参数API验证');
        console.log('-'.repeat(80));

        const celestialResponse = await makeRequest('GET', '/api/celestial-bodies');
        const test1a = celestialResponse.status === 200;
        const test1b = celestialResponse.data.earth !== undefined;
        const test1c = celestialResponse.data.moon !== undefined;
        const test1d = celestialResponse.data.earth.mass === 5.972e24;
        const test1e = celestialResponse.data.moon.mass === 7.342e22;

        if (test1a) passed++; else failed++;
        if (test1b) passed++; else failed++;
        if (test1c) passed++; else failed++;
        if (test1d) passed++; else failed++;
        if (test1e) passed++; else failed++;

        results.push({ test: 'API响应状态码', passed: test1a, detail: `状态码: ${celestialResponse.status}` });
        results.push({ test: '地球数据存在', passed: test1b, detail: test1b ? '已找到' : '未找到' });
        results.push({ test: '月球数据存在', passed: test1c, detail: test1c ? '已找到' : '未找到' });
        results.push({ test: '地球质量正确性', passed: test1d, detail: `质量: ${celestialResponse.data.earth?.mass}` });
        results.push({ test: '月球质量正确性', passed: test1e, detail: `质量: ${celestialResponse.data.moon?.mass}` });

        console.log(`  ${test1a ? '✓' : '✗'} API响应状态码 - ${celestialResponse.status}`);
        console.log(`  ${test1b ? '✓' : '✗'} 地球数据存在`);
        console.log(`  ${test1c ? '✓' : '✗'} 月球数据存在`);
        console.log(`  ${test1d ? '✓' : '✗'} 地球质量正确性`);
        console.log(`  ${test1e ? '✓' : '✗'} 月球质量正确性`);

        console.log('\n📋 测试组2: 轨道记录POST API验证');
        console.log('-'.repeat(80));

        const testRecords = [];
        const recordCount = 100;
        const startTime = Date.now();

        for (let i = 0; i < recordCount; i++) {
            const record = {
                score: Math.floor(Math.random() * 100),
                semiMajorAxis: 150000000 + i * 1000000,
                eccentricity: 0.01 + Math.random() * 0.1,
                inclination: Math.random() * Math.PI / 3,
                energy: -50000000 + Math.random() * 10000000,
                angularMomentum: 3e14 + Math.random() * 1e13,
                position: {
                    x: 200000000 * Math.cos(i * 0.1),
                    y: 200000000 * Math.sin(i * 0.1)
                },
                velocity: {
                    x: -2000 * Math.sin(i * 0.1),
                    y: 2000 * Math.cos(i * 0.1)
                },
                tidalForceMagnitude: 0.5 + Math.sin(i * 0.05) * 0.3,
                lunarDistance: 384400000 + Math.sin(i * 0.02) * 10000000,
                timestamp: startTime + i * 1000,
                timeIndex: i
            };
            testRecords.push(record);
        }

        let postSuccessCount = 0;
        const postedIds = [];

        for (let i = 0; i < testRecords.length; i++) {
            const response = await makeRequest('POST', '/api/orbit-records', testRecords[i]);
            if (response.status === 200 && response.data.success) {
                postSuccessCount++;
                if (response.data.record && response.data.record.id) {
                    postedIds.push(response.data.record.id);
                }
            }
        }

        const test2a = postSuccessCount === recordCount;
        const test2b = postedIds.length === recordCount;
        const test2c = new Set(postedIds).size === postedIds.length;

        if (test2a) passed++; else failed++;
        if (test2b) passed++; else failed++;
        if (test2c) passed++; else failed++;

        results.push({ test: 'POST记录全部成功', passed: test2a, detail: `${postSuccessCount}/${recordCount}条` });
        results.push({ test: '返回ID完整性', passed: test2b, detail: `${postedIds.length}/${recordCount}个ID` });
        results.push({ test: 'ID唯一性', passed: test2c, detail: test2c ? '无重复ID' : '存在重复ID' });

        console.log(`  ${test2a ? '✓' : '✗'} POST记录全部成功 - ${postSuccessCount}/${recordCount}条`);
        console.log(`  ${test2b ? '✓' : '✗'} 返回ID完整性 - ${postedIds.length}/${recordCount}个ID`);
        console.log(`  ${test2c ? '✓' : '✗'} ID唯一性`);

        console.log('\n📋 测试组3: 轨道记录GET API验证');
        console.log('-'.repeat(80));

        const getResponse = await makeRequest('GET', '/api/orbit-records');
        const test3a = getResponse.status === 200;
        const test3b = Array.isArray(getResponse.data);
        const test3c = getResponse.data.length >= recordCount;

        if (test3a) passed++; else failed++;
        if (test3b) passed++; else failed++;
        if (test3c) passed++; else failed++;

        results.push({ test: 'GET响应状态码', passed: test3a, detail: `状态码: ${getResponse.status}` });
        results.push({ test: '返回数据类型', passed: test3b, detail: test3b ? '是数组' : '不是数组' });
        results.push({ test: '记录数量一致性', passed: test3c, detail: `${getResponse.data?.length}条记录` });

        console.log(`  ${test3a ? '✓' : '✗'} GET响应状态码 - ${getResponse.status}`);
        console.log(`  ${test3b ? '✓' : '✗'} 返回数据类型 - ${test3b ? '数组' : '非数组'}`);
        console.log(`  ${test3c ? '✓' : '✗'} 记录数量一致性 - ${getResponse.data?.length}条`);

        console.log('\n📋 测试组4: 时间序列数据完整性验证');
        console.log('-'.repeat(80));

        const records = getResponse.data;
        const requiredFields = ['id', 'score', 'semiMajorAxis', 'eccentricity', 'energy', 'timestamp'];
        
        let missingFields = 0;
        let invalidValues = 0;
        let timeOrderErrors = 0;
        let lastTimestamp = 0;

        records.forEach((r, idx) => {
            requiredFields.forEach(field => {
                if (r[field] === undefined || r[field] === null) missingFields++;
            });

            if (!isFinite(r.semiMajorAxis) || r.semiMajorAxis <= 0 ||
                !isFinite(r.eccentricity) || r.eccentricity < 0 ||
                !isFinite(r.energy)) {
                invalidValues++;
            }

            if (r.timestamp < lastTimestamp) {
                timeOrderErrors++;
            }
            lastTimestamp = r.timestamp;
        });

        const test4a = missingFields === 0;
        const test4b = invalidValues === 0;
        const test4c = timeOrderErrors === 0;

        if (test4a) passed++; else failed++;
        if (test4b) passed++; else failed++;
        if (test4c) passed++; else failed++;

        results.push({ test: '字段完整性', passed: test4a, detail: `缺失字段数: ${missingFields}` });
        results.push({ test: '数值有效性', passed: test4b, detail: `无效值数: ${invalidValues}` });
        results.push({ test: '时间戳顺序正确性', passed: test4c, detail: `乱序数: ${timeOrderErrors}` });

        console.log(`  ${test4a ? '✓' : '✗'} 字段完整性 - 缺失${missingFields}个字段`);
        console.log(`  ${test4b ? '✓' : '✗'} 数值有效性 - ${invalidValues}个无效值`);
        console.log(`  ${test4c ? '✓' : '✗'} 时间戳顺序正确性 - ${timeOrderErrors}个乱序`);

        console.log('\n📋 测试组5: 天体参数更新API验证');
        console.log('-'.repeat(80));

        const updateEarthResponse = await makeRequest('POST', '/api/celestial-bodies/earth', {
            radius: 6371
        });

        const updateMoonResponse = await makeRequest('POST', '/api/celestial-bodies/moon', {
            orbitRadius: 384400
        });

        const test5a = updateEarthResponse.status === 200;
        const test5b = updateMoonResponse.status === 200;
        const test5c = updateEarthResponse.data.success === true;
        const test5d = updateMoonResponse.data.success === true;

        if (test5a) passed++; else failed++;
        if (test5b) passed++; else failed++;
        if (test5c) passed++; else failed++;
        if (test5d) passed++; else failed++;

        results.push({ test: '地球更新API状态', passed: test5a, detail: `状态码: ${updateEarthResponse.status}` });
        results.push({ test: '月球更新API状态', passed: test5b, detail: `状态码: ${updateMoonResponse.status}` });
        results.push({ test: '地球更新成功标志', passed: test5c, detail: test5c ? 'success=true' : 'success=false' });
        results.push({ test: '月球更新成功标志', passed: test5d, detail: test5d ? 'success=true' : 'success=false' });

        console.log(`  ${test5a ? '✓' : '✗'} 地球更新API状态 - ${updateEarthResponse.status}`);
        console.log(`  ${test5b ? '✓' : '✗'} 月球更新API状态 - ${updateMoonResponse.status}`);
        console.log(`  ${test5c ? '✓' : '✗'} 地球更新成功标志`);
        console.log(`  ${test5d ? '✓' : '✗'} 月球更新成功标志`);

        console.log('\n📋 测试组6: 大规模时间序列数据压力测试');
        console.log('-'.repeat(80));

        const stressTestCount = 500;
        const stressStartTime = Date.now();

        for (let i = 0; i < stressTestCount; i++) {
            const record = {
                score: i % 100,
                semiMajorAxis: 80000000 + i * 1000,
                eccentricity: 0.001 + (i % 100) * 0.0001,
                energy: -37500000 + i * 100,
                timestamp: Date.now() + i
            };
            await makeRequest('POST', '/api/orbit-records', record);
        }

        const stressEndTime = Date.now();
        const stressDuration = stressEndTime - stressStartTime;

        const finalGetResponse = await makeRequest('GET', '/api/orbit-records');
        const test6a = finalGetResponse.data.length >= recordCount + stressTestCount;
        const test6b = stressDuration < 10000;

        if (test6a) passed++; else failed++;
        if (test6b) passed++; else failed++;

        results.push({ test: '大规模数据存储能力', passed: test6a, detail: `总计${finalGetResponse.data?.length}条` });
        results.push({ test: 'API响应性能', passed: test6b, detail: `${stressDuration}ms` });

        console.log(`  ${test6a ? '✓' : '✗'} 大规模数据存储能力 - 总计${finalGetResponse.data?.length}条`);
        console.log(`  ${test6b ? '✓' : '✗'} API响应性能 - ${stressDuration}ms完成${stressTestCount}条`);

    } catch (error) {
        console.log('  ❌ 测试过程出错:', error.message);
        failed += 5;
    }

    console.log('\n' + '='.repeat(80));
    console.log('📊 后端API测试汇总');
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
        console.log('  ✅ 所有API测试通过！后端系统功能完整，性能良好。');
    } else if (failed <= 3) {
        console.log('  ⚠️  大部分测试通过，存在少量需要优化的地方。');
    } else {
        console.log('  ❌ 多项测试未通过，需要检查后端实现。');
    }

    console.log('\n' + '='.repeat(80) + '\n');

    return { passed, failed, results };
}

runBackendAPITests();
