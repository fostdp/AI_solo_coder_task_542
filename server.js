const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let celestialBodies = {
  earth: {
    mass: 5.972e24,
    radius: 6371,
    position: { x: 0, y: 0 },
    color: '#4A90D9'
  },
  moon: {
    mass: 7.342e22,
    radius: 1737,
    position: { x: 384400, y: 0 },
    orbitRadius: 384400,
    angularVelocity: 2.6617e-6,
    color: '#C0C0C0'
  }
};

let orbitRecords = [];

app.get('/api/celestial-bodies', (req, res) => {
  res.json(celestialBodies);
});

app.post('/api/orbit-records', (req, res) => {
  const record = {
    id: Date.now() + Math.floor(Math.random() * 1000000),
    ...req.body,
    receivedAt: new Date().toISOString()
  };
  orbitRecords.push(record);
  res.json({ success: true, record });
});

app.post('/api/orbit-records/batch', (req, res) => {
  const { records, batchSize } = req.body;
  const now = new Date().toISOString();
  
  const processedRecords = records.map(r => ({
    id: Date.now() + Math.floor(Math.random() * 1000000),
    ...r,
    receivedAt: now
  }));
  
  orbitRecords = [...orbitRecords, ...processedRecords];
  
  res.json({ 
    success: true, 
    received: processedRecords.length,
    totalRecords: orbitRecords.length,
    batchSize: batchSize
  });
});

app.get('/api/orbit-records', (req, res) => {
  const { limit, sort } = req.query;
  let result = [...orbitRecords];
  
  if (sort === 'desc') {
    result.reverse();
  }
  
  if (limit) {
    result = result.slice(0, parseInt(limit));
  }
  
  res.json(result);
});

app.get('/api/orbit-records/stats', (req, res) => {
  const adaptiveSamples = orbitRecords.filter(r => r.isAdaptiveSample).length;
  const regularSamples = orbitRecords.length - adaptiveSamples;
  
  res.json({
    totalRecords: orbitRecords.length,
    adaptiveSamples: adaptiveSamples,
    regularSamples: regularSamples,
    adaptiveRatio: orbitRecords.length > 0 ? (adaptiveSamples / orbitRecords.length * 100).toFixed(1) : 0,
    oldestRecord: orbitRecords.length > 0 ? orbitRecords[0].receivedAt : null,
    newestRecord: orbitRecords.length > 0 ? orbitRecords[orbitRecords.length - 1].receivedAt : null
  });
});

app.post('/api/celestial-bodies/:name', (req, res) => {
  const name = req.params.name;
  if (celestialBodies[name]) {
    celestialBodies[name] = { ...celestialBodies[name], ...req.body };
    res.json({ success: true, body: celestialBodies[name] });
  } else {
    res.status(404).json({ success: false, error: '天体未找到' });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
