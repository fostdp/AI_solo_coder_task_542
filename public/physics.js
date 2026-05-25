const G = 6.674e-11;
const SCALE = 0.002;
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
        this.velocity = new Vector2(0, 0);
        this.color = config.color;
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
    
    getPositionAtTime(t) {
        if (this.angularVelocity > 0) {
            const angle = this.angle + this.angularVelocity * t;
            return new Vector2(
                this.orbitRadius * Math.cos(angle),
                this.orbitRadius * Math.sin(angle)
            );
        }
        return this.position.clone();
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
    
    static calculateTidalForceGradient(position, earth, moon) {
        const earthAcc = this.calculateGravitationalAcceleration(position, earth);
        const moonAcc = this.calculateGravitationalAcceleration(position, moon);
        return earthAcc.add(moonAcc);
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
        this.radius = 8;
        this.color = '#FFD700';
        this.trail = [];
        this.maxTrailLength = 500;
        this.orbitalElements = {
            semiMajorAxis: 0,
            eccentricity: 0,
            inclination: 0,
            trueAnomaly: 0
        };
        this.energy = 0;
        this.angularMomentum = 0;
        this.lastRecordPosition = null;
        this.lastRecordVelocity = null;
        this.adaptiveSampleThreshold = 1000000;
    }
    
    update(dt, celestialBodies, timeScale) {
        const { dp, dv } = OrbitIntegrator.rk4Step(this, celestialBodies, dt, timeScale);
        
        this.position = this.position.add(dp);
        this.velocity = this.velocity.add(dv);
        
        this.trail.push({ x: this.position.x, y: this.position.y });
        if (this.trail.length > this.maxTrailLength) {
            this.trail.shift();
        }
        
        this.calculateOrbitalElements(celestialBodies);
    }
    
    shouldAdaptiveSample() {
        if (!this.lastRecordPosition || !this.lastRecordVelocity) {
            this.lastRecordPosition = this.position.clone();
            this.lastRecordVelocity = this.velocity.clone();
            return true;
        }
        
        const posChange = this.position.distance(this.lastRecordPosition);
        const velChange = this.velocity.distance(this.lastRecordVelocity);
        
        if (posChange > this.adaptiveSampleThreshold || velChange > 100) {
            this.lastRecordPosition = this.position.clone();
            this.lastRecordVelocity = this.velocity.clone();
            return true;
        }
        
        return false;
    }
    
    calculateOrbitalElements(celestialBodies) {
        if (celestialBodies.length === 0) return;
        
        const primaryBody = celestialBodies[0];
        const r = this.position.sub(primaryBody.position);
        const v = this.velocity;
        
        const rMag = Math.max(r.length(), SOFTENING_FACTOR);
        const vMag = v.length();
        
        const h = new Vector2(
            r.x * v.y - r.y * v.x,
            0
        );
        this.angularMomentum = Math.abs(h.x);
        
        const specificEnergy = (vMag * vMag) / 2 - (G * primaryBody.mass) / rMag;
        this.energy = Math.max(specificEnergy, -1e10);
        
        if (Math.abs(specificEnergy) > 1e-10) {
            const a = -(G * primaryBody.mass) / (2 * specificEnergy);
            this.orbitalElements.semiMajorAxis = Math.max(Math.abs(a), SOFTENING_FACTOR);
        } else {
            this.orbitalElements.semiMajorAxis = rMag;
        }
        
        const eVecNumerator = r.mul(vMag * vMag - G * primaryBody.mass / rMag).sub(v.mul(r.dot(v)));
        const eVec = eVecNumerator.div(G * primaryBody.mass);
        this.orbitalElements.eccentricity = Math.min(eVec.length(), 0.999);
        
        this.orbitalElements.trueAnomaly = Math.atan2(r.y, r.x);
    }
}

class PhysicsEngine {
    constructor() {
        this.bodies = [];
        this.satellites = [];
        this.dt = 1;
        this.timeScale = 10;
        this.forceCalculator = GravityForceCalculator;
        this.integrator = OrbitIntegrator;
    }
    
    addBody(body) {
        this.bodies.push(body);
    }
    
    addSatellite(satellite) {
        this.satellites.push(satellite);
    }
    
    removeAllSatellites() {
        this.satellites = [];
    }
    
    calculateSatelliteAcceleration(satellite, position = null) {
        const pos = position || satellite.position;
        return this.forceCalculator.calculateTotalAcceleration(pos, this.bodies);
    }
    
    update() {
        this.bodies.forEach(body => body.update(this.dt * this.timeScale));
        
        this.satellites.forEach(satellite => {
            satellite.update(this.dt, this.bodies, this.timeScale);
        });
    }
    
    getEarth() {
        return this.bodies.find(b => b.name === 'earth');
    }
    
    getMoon() {
        return this.bodies.find(b => b.name === 'moon');
    }
    
    getCelestialBody(name) {
        return this.bodies.find(b => b.name === name);
    }
}

class AdaptiveSampler {
    constructor() {
        this.lastSampleTime = 0;
        this.lastSampleState = null;
        this.minInterval = 1;
        this.maxInterval = 100;
        this.changeThreshold = 100000;
        this.sampleCount = 0;
        this.totalSamples = 0;
        this.forceChangeThreshold = 1e-6;
        this.lastForceMagnitude = 0;
    }
    
    shouldSample(currentTime, satellite, gravityCalculator, celestialBodies) {
        const timeSinceLastSample = currentTime - this.lastSampleTime;
        
        if (timeSinceLastSample < this.minInterval) {
            return false;
        }
        
        const currentForce = gravityCalculator.calculateTotalAcceleration(satellite.position, celestialBodies);
        const currentForceMagnitude = currentForce.length();
        const forceChangeRate = Math.abs(currentForceMagnitude - this.lastForceMagnitude) / Math.max(this.lastForceMagnitude, 1e-10);
        
        const dynamicInterval = this.calculateDynamicInterval(forceChangeRate);
        
        if (timeSinceLastSample >= dynamicInterval) {
            this.lastSampleTime = currentTime;
            this.lastForceMagnitude = currentForceMagnitude;
            this.lastSampleState = {
                position: satellite.position.clone(),
                velocity: satellite.velocity.clone(),
                semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
                eccentricity: satellite.orbitalElements.eccentricity,
                forceMagnitude: currentForceMagnitude
            };
            this.sampleCount++;
            this.totalSamples++;
            return true;
        }
        
        if (this.lastSampleState) {
            const posChange = satellite.position.distance(this.lastSampleState.position);
            const eccChange = Math.abs(satellite.orbitalElements.eccentricity - this.lastSampleState.eccentricity);
            const aChange = Math.abs(satellite.orbitalElements.semiMajorAxis - this.lastSampleState.semiMajorAxis);
            
            if (posChange > this.changeThreshold || eccChange > 0.005 || aChange > 500000) {
                this.lastSampleTime = currentTime;
                this.lastForceMagnitude = currentForceMagnitude;
                this.lastSampleState = {
                    position: satellite.position.clone(),
                    velocity: satellite.velocity.clone(),
                    semiMajorAxis: satellite.orbitalElements.semiMajorAxis,
                    eccentricity: satellite.orbitalElements.eccentricity,
                    forceMagnitude: currentForceMagnitude
                };
                this.sampleCount++;
                this.totalSamples++;
                return true;
            }
        }
        
        return false;
    }
    
    calculateDynamicInterval(forceChangeRate) {
        if (forceChangeRate > 0.1) {
            return this.minInterval;
        } else if (forceChangeRate > 0.01) {
            return this.maxInterval / 4;
        } else if (forceChangeRate > 0.001) {
            return this.maxInterval / 2;
        }
        return this.maxInterval;
    }
    
    resetStats() {
        this.sampleCount = 0;
    }
    
    getStats() {
        return {
            currentWindowSamples: this.sampleCount,
            totalSamples: this.totalSamples,
            lastForceMagnitude: this.lastForceMagnitude
        };
    }
}

class CelestialMechanicsModule {
    constructor() {
        this.gravity = GravityForceCalculator;
        this.integrator = OrbitIntegrator;
    }
    
    getTotalAcceleration(position, bodies) {
        return this.gravity.calculateTotalAcceleration(position, bodies);
    }
    
    integrateOrbit(satellite, bodies, dt, timeScale) {
        return this.integrator.rk4Step(satellite, bodies, dt, timeScale);
    }
    
    getTidalForce(position, earth, moon) {
        return this.gravity.calculateTidalForceGradient(position, earth, moon);
    }
}
