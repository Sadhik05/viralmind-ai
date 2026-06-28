const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Local storage directory for data files
const DB_DIR = path.join(__dirname, '../data');
if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
}

function getFilePath(modelName) {
    return path.join(DB_DIR, `${modelName.toLowerCase()}s.json`);
}

function readData(modelName) {
    const file = getFilePath(modelName);
    if (!fs.existsSync(file)) return [];
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
        return [];
    }
}

function writeData(modelName, data) {
    const file = getFilePath(modelName);
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// Helper to generate a 24-character MongoDB-like hex ID
function generateObjectId() {
    return crypto.randomBytes(12).toString('hex');
}

// Chainable query wrapper to mimic Mongoose Query objects (thenables)
class MockQuery {
    constructor(promise) {
        this.promise = promise;
    }
    
    select(fields) {
        // Chained .select() simply returns the query object itself
        return this;
    }
    
    sort(sortOptions) {
        this.promise = this.promise.then(results => {
            if (!Array.isArray(results)) return results;
            const sorted = [...results];
            for (let sortKey in sortOptions) {
                let direction = sortOptions[sortKey];
                sorted.sort((a, b) => {
                    let valA = a[sortKey];
                    let valB = b[sortKey];
                    if (valA && valB && (sortKey === 'createdAt' || sortKey.endsWith('Date') || sortKey.endsWith('Time') || sortKey.includes('scheduledTime'))) {
                        valA = new Date(valA);
                        valB = new Date(valB);
                    }
                    if (valA < valB) return direction === -1 ? 1 : -1;
                    if (valA > valB) return direction === -1 ? -1 : 1;
                    return 0;
                });
            }
            return sorted;
        });
        return this;
    }
    
    limit(count) {
        this.promise = this.promise.then(results => {
            if (!Array.isArray(results)) return results;
            return results.slice(0, count);
        });
        return this;
    }
    
    then(onResolve, onReject) {
        return this.promise.then(onResolve, onReject);
    }
}

const mockMongoose = {
    connect: async () => {
        console.log('Mock MongoDB: Connected successfully to local JSON data storage.');
        return true;
    },
    disconnect: async () => {
        return true;
    },
    Schema: class Schema {
        constructor(definition, options) {
            this.definition = definition;
            this.options = options;
            this.preHooks = {};
        }
        pre(action, fn) {
            this.preHooks[action] = fn;
        }
    },
    model: function(modelName, schema) {
        class MockModel {
            constructor(data = {}) {
                Object.assign(this, data);
                if (!this._id) {
                    this._id = generateObjectId();
                }
                if (!this.createdAt) {
                    this.createdAt = new Date().toISOString();
                }
            }

            isModified(path) {
                return true;
            }

            async save() {
                if (schema && schema.preHooks && schema.preHooks['save']) {
                    const self = this;
                    const hookFn = schema.preHooks['save'];
                    await new Promise((resolve, reject) => {
                        let isResolved = false;
                        const next = (err) => {
                            if (isResolved) return;
                            isResolved = true;
                            if (err) reject(err);
                            else resolve();
                        };
                        try {
                            const res = hookFn.call(self, next);
                            if (res && typeof res.then === 'function') {
                                res.then(() => {
                                    if (!isResolved) {
                                        isResolved = true;
                                        resolve();
                                    }
                                }).catch(err => {
                                    if (!isResolved) {
                                        isResolved = true;
                                        reject(err);
                                    }
                                });
                            }
                        } catch (err) {
                            if (!isResolved) {
                                isResolved = true;
                                reject(err);
                            }
                        }
                    });
                }
                
                const all = readData(modelName);
                const index = all.findIndex(item => String(item._id) === String(this._id));
                
                const serialized = {};
                for (let key of Object.keys(this)) {
                    if (typeof this[key] !== 'function') {
                        serialized[key] = this[key];
                    }
                }

                if (index >= 0) {
                    all[index] = serialized;
                } else {
                    all.push(serialized);
                }
                writeData(modelName, all);
                return this;
            }

            static find(query = {}) {
                const promise = (async () => {
                    const all = readData(modelName);
                    return all.filter(item => {
                        for (let key in query) {
                            let val = query[key];
                            if (val && typeof val === 'object' && val._id) {
                                val = val._id.toString();
                            }
                            let itemVal = item[key];
                            if (itemVal && typeof itemVal === 'object' && itemVal._id) {
                                itemVal = itemVal._id.toString();
                            }
                            if (String(itemVal) !== String(val)) {
                                return false;
                            }
                        }
                        return true;
                    }).map(item => new MockModel(item));
                })();
                return new MockQuery(promise);
            }

            static findOne(query = {}) {
                const promise = (async () => {
                    const all = readData(modelName);
                    const found = all.find(item => {
                        for (let key in query) {
                            let val = query[key];
                            let itemVal = item[key];
                            if (String(itemVal) !== String(val)) {
                                return false;
                            }
                        }
                        return true;
                    });
                    return found ? new MockModel(found) : null;
                })();
                return new MockQuery(promise);
            }

            static findById(id) {
                const promise = (async () => {
                    const all = readData(modelName);
                    const found = all.find(item => String(item._id) === String(id));
                    return found ? new MockModel(found) : null;
                })();
                return new MockQuery(promise);
            }

            static findOneAndDelete(query = {}) {
                const promise = (async () => {
                    const all = readData(modelName);
                    const foundIndex = all.findIndex(item => {
                        for (let key in query) {
                            let val = query[key];
                            let itemVal = item[key];
                            if (String(itemVal) !== String(val)) {
                                return false;
                            }
                        }
                        return true;
                    });
                    if (foundIndex >= 0) {
                        const deleted = all.splice(foundIndex, 1)[0];
                        writeData(modelName, all);
                        return new MockModel(deleted);
                    }
                    return null;
                })();
                return new MockQuery(promise);
            }

            static async countDocuments(query = {}) {
                const results = await MockModel.find(query);
                return results.length;
            }
        }

        return MockModel;
    }
};

mockMongoose.Schema.Types = {
    ObjectId: String,
    Mixed: Object
};

module.exports = mockMongoose;
