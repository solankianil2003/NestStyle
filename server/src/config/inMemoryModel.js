const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const collections = new Map();
const modelRegistry = new Map();

function getStore(name) {
  if (!collections.has(name)) {
    collections.set(name, new Map());
  }
  return collections.get(name);
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function isObjectIdLike(val) {
  if (!val) return false;
  if (val instanceof mongoose.Types.ObjectId) return true;
  if (typeof val === 'object' && val._bsontype === 'ObjectId') return true;
  return false;
}

function deepCloneValue(val) {
  if (val === null || typeof val !== 'object') return val;
  if (val instanceof Date) return new Date(val.getTime());
  if (val instanceof RegExp) return new RegExp(val.source, val.flags);
  if (isObjectIdLike(val)) return new mongoose.Types.ObjectId(String(val));
  if (Array.isArray(val)) return val.map(deepCloneValue);
  if (Buffer.isBuffer(val)) return Buffer.from(val);
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    out[k] = deepCloneValue(v);
  }
  return out;
}

function valuesEqual(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  if (isObjectIdLike(a) || isObjectIdLike(b)) {
    return String(a) === String(b);
  }
  if (a instanceof Date || b instanceof Date) {
    const ta = new Date(a).getTime();
    const tb = new Date(b).getTime();
    return !Number.isNaN(ta) && ta === tb;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return String(a) === String(b);
  }
  return a === b;
}

function compareValues(a, b) {
  if (a instanceof Date || b instanceof Date) {
    return new Date(a).getTime() - new Date(b).getTime();
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    return a.localeCompare(b);
  }
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) {
    return na - nb;
  }
  return String(a ?? '').localeCompare(String(b ?? ''));
}

function getPathValues(obj, path) {
  const parts = String(path).split('.');
  let current = [{ val: obj, fromArray: false }];

  for (const part of parts) {
    const next = [];
    for (const item of current) {
      if (item.val == null) continue;
      if (Array.isArray(item.val)) {
        for (const el of item.val) {
          if (el != null && typeof el === 'object') {
            next.push({ val: el[part], fromArray: true });
          }
        }
      } else if (typeof item.val === 'object') {
        const v = item.val[part];
        if (Array.isArray(v)) {
          for (const el of v) {
            next.push({ val: el, fromArray: true });
          }
        } else {
          next.push({ val: v, fromArray: item.fromArray });
        }
      }
    }
    current = next;
  }

  return current;
}

function matchSingleValue(val, cond) {
  if (cond instanceof RegExp) {
    return val != null && cond.test(String(val));
  }
  if (cond === null) {
    return val === null || val === undefined;
  }
  if (
    cond &&
    typeof cond === 'object' &&
    !isObjectIdLike(cond) &&
    !(cond instanceof Date) &&
    !Array.isArray(cond)
  ) {
    const ops = Object.keys(cond);
    const hasOperator = ops.some((k) => k.startsWith('$'));
    if (hasOperator) {
      for (const op of ops) {
        const target = cond[op];
        if (op === '$in') {
          if (!Array.isArray(target) || !target.some((item) => valuesEqual(val, item))) {
            return false;
          }
        } else if (op === '$nin') {
          if (Array.isArray(target) && target.some((item) => valuesEqual(val, item))) {
            return false;
          }
        } else if (op === '$ne') {
          if (valuesEqual(val, target)) return false;
        } else if (op === '$gte') {
          if (val == null || compareValues(val, target) < 0) return false;
        } else if (op === '$gt') {
          if (val == null || compareValues(val, target) <= 0) return false;
        } else if (op === '$lte') {
          if (val == null || compareValues(val, target) > 0) return false;
        } else if (op === '$lt') {
          if (val == null || compareValues(val, target) >= 0) return false;
        } else if (op === '$exists') {
          const exists = val !== undefined;
          if (Boolean(target) !== exists) return false;
        }
      }
      return true;
    }
  }
  return valuesEqual(val, cond);
}

function matchesFilter(doc, filter) {
  if (!filter || typeof filter !== 'object') return true;
  for (const [key, cond] of Object.entries(filter)) {
    if (cond === undefined) continue;
    if (key === '$or') {
      if (!Array.isArray(cond) || !cond.some((sub) => matchesFilter(doc, sub))) {
        return false;
      }
      continue;
    }
    if (key === '$and') {
      if (!Array.isArray(cond) || !cond.every((sub) => matchesFilter(doc, sub))) {
        return false;
      }
      continue;
    }

    const entries = getPathValues(doc, key);
    if (entries.length === 0) {
      if (!matchSingleValue(undefined, cond)) return false;
      continue;
    }

    const isArrayField = entries.some((e) => e.fromArray);
    if (
      isArrayField &&
      cond &&
      typeof cond === 'object' &&
      !isObjectIdLike(cond) &&
      cond.$ne !== undefined
    ) {
      if (!entries.every((e) => matchSingleValue(e.val, cond))) return false;
    } else {
      if (!entries.some((e) => matchSingleValue(e.val, cond))) return false;
    }
  }
  return true;
}

function getNestedValue(obj, path) {
  return String(path)
    .split('.')
    .reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
}

function setNestedValue(obj, path, value) {
  const parts = String(path).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object') {
      cur[p] = {};
    }
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function applySelect(plain, selectSpec) {
  if (!selectSpec) return plain;
  const tokens =
    typeof selectSpec === 'string'
      ? selectSpec.trim().split(/\s+/).filter(Boolean)
      : Object.entries(selectSpec)
          .filter(([, v]) => v === 0 || v === 1 || v === false || v === true)
          .map(([k, v]) => (v ? k : `-${k}`));

  if (tokens.length === 0) return plain;

  const excludes = tokens.filter((t) => t.startsWith('-')).map((t) => t.slice(1));
  const includes = tokens.filter((t) => !t.startsWith('-'));

  if (includes.length > 0) {
    const out = {};
    if (!excludes.includes('_id') && plain._id !== undefined) {
      out._id = plain._id;
    }
    for (const field of includes) {
      const val = getNestedValue(plain, field);
      if (val !== undefined) {
        setNestedValue(out, field, val);
      }
    }
    return out;
  }

  const out = { ...plain };
  for (const field of excludes) {
    delete out[field];
  }
  return out;
}

function resolveRefModelName(schema, dotPath) {
  const parts = String(dotPath).split('.');
  let currentSchema = schema;
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    const pathType = currentSchema?.path(p);
    if (!pathType) return null;
    if (i === parts.length - 1) {
      return pathType.options?.ref || pathType.caster?.options?.ref || null;
    }
    if (pathType.schema) {
      currentSchema = pathType.schema;
    } else {
      return null;
    }
  }
  return null;
}

function populatePlain(plain, schema, populateList) {
  if (!populateList || populateList.length === 0) return plain;
  const result = deepCloneValue(plain);

  for (const pop of populateList) {
    const path = typeof pop === 'string' ? pop : pop.path;
    const select = typeof pop === 'object' ? pop.select : null;
    const refName = resolveRefModelName(schema, path);
    if (!refName) continue;

    const refStore = getStore(refName);
    const parts = path.split('.');

    const attachRef = (target, idx) => {
      if (!target || typeof target !== 'object') return;
      const key = parts[idx];
      if (idx === parts.length - 1) {
        const refId = target[key];
        if (!refId) return;
        const found = refStore.get(String(refId));
        if (found) {
          target[key] = applySelect(deepCloneValue(found), select);
        }
        return;
      }
      const next = target[key];
      if (Array.isArray(next)) {
        for (const el of next) attachRef(el, idx + 1);
      } else if (next && typeof next === 'object') {
        attachRef(next, idx + 1);
      }
    };

    attachRef(result, 0);
  }

  return result;
}

function wrapDoc(name, RealModel, schema, plainData, opts = {}) {
  const store = getStore(name);
  let doc;
  if (opts.isNew) {
    doc = new RealModel(plainData);
  } else {
    doc = RealModel.hydrate(plainData);
  }

  if (opts.excludedFields && opts.excludedFields.length > 0) {
    for (const f of opts.excludedFields) {
      doc.set(f, undefined, { strict: false });
    }
  }

  Object.defineProperty(doc, 'save', {
    configurable: true,
    writable: true,
    value: async function saveInMemory() {
      const existing = store.get(String(doc._id));
      await doc.validate();

      if (name === 'User') {
        const rawPw = doc.get('password');
        if (rawPw && (doc.isNew || doc.isModified('password')) && !String(rawPw).startsWith('$2')) {
          const hashed = await bcrypt.hash(String(rawPw), 10);
          doc.set('password', hashed);
        }
      }

      const obj = doc.toObject({ depopulate: true });
      if (existing) {
        for (const [k, v] of Object.entries(existing)) {
          if (obj[k] === undefined && v !== undefined) {
            obj[k] = v;
          }
        }
      }
      if (schema.options?.timestamps) {
        const now = new Date();
        if (!obj.createdAt) obj.createdAt = now;
        obj.updatedAt = now;
      }

      store.set(String(obj._id), deepCloneValue(obj));
      doc.isNew = false;
      return doc;
    },
  });

  Object.defineProperty(doc, 'populate', {
    configurable: true,
    writable: true,
    value: async function populateInMemory(path, select) {
      const popSpec = typeof path === 'string' ? { path, select } : path;
      const populated = populatePlain(doc.toObject({ depopulate: true }), schema, [popSpec]);
      const parts = String(popSpec.path).split('.');
      if (parts.length === 1) {
        doc.set(parts[0], populated[parts[0]], { strict: false });
      } else {
        doc.set(parts[0], populated[parts[0]], { strict: false });
      }
      return doc;
    },
  });

  return doc;
}

function createQuery(name, RealModel, schema, filter, single = false) {
  const state = {
    sortSpec: null,
    limitCount: null,
    selectSpec: null,
    populates: [],
  };

  const execute = async () => {
    const store = getStore(name);
    let matches = [];
    for (const raw of store.values()) {
      if (matchesFilter(raw, filter)) {
        matches.push(raw);
      }
    }

    if (state.sortSpec) {
      const entries = Object.entries(state.sortSpec);
      matches.sort((a, b) => {
        for (const [field, dir] of entries) {
          const va = getNestedValue(a, field);
          const vb = getNestedValue(b, field);
          const cmp = compareValues(va, vb);
          if (cmp !== 0) return (dir < 0 ? -1 : 1) * cmp;
        }
        return 0;
      });
    }

    if (state.limitCount != null && state.limitCount >= 0) {
      matches = matches.slice(0, state.limitCount);
    }

    const excludedFields =
      typeof state.selectSpec === 'string'
        ? state.selectSpec
            .split(/\s+/)
            .filter((t) => t.startsWith('-'))
            .map((t) => t.slice(1))
        : [];

    const hydrateItem = (raw) => {
      let obj = deepCloneValue(raw);
      if (state.populates.length > 0) {
        obj = populatePlain(obj, schema, state.populates);
      }
      if (state.selectSpec) {
        obj = applySelect(obj, state.selectSpec);
      }
      return wrapDoc(name, RealModel, schema, obj, { excludedFields });
    };

    if (single) {
      return matches.length > 0 ? hydrateItem(matches[0]) : null;
    }
    return matches.map(hydrateItem);
  };

  const query = {
    sort(spec) {
      state.sortSpec = spec;
      return query;
    },
    limit(n) {
      state.limitCount = Number(n);
      return query;
    },
    select(spec) {
      state.selectSpec = spec;
      return query;
    },
    populate(path, select) {
      state.populates.push(typeof path === 'string' ? { path, select } : path);
      return query;
    },
    exec: execute,
    then(resolve, reject) {
      return execute().then(resolve, reject);
    },
    catch(reject) {
      return execute().catch(reject);
    },
  };

  return query;
}

function createInMemoryApi(name, RealModel, schema) {
  const store = getStore(name);

  return {
    find(filter = {}) {
      return createQuery(name, RealModel, schema, filter, false);
    },
    findOne(filter = {}) {
      return createQuery(name, RealModel, schema, filter, true);
    },
    findById(id) {
      return createQuery(name, RealModel, schema, { _id: id }, true);
    },
    async create(data) {
      if (Array.isArray(data)) {
        const docs = [];
        for (const item of data) {
          const doc = wrapDoc(name, RealModel, schema, item, { isNew: true });
          await doc.save();
          docs.push(doc);
        }
        return docs;
      }
      const doc = wrapDoc(name, RealModel, schema, data, { isNew: true });
      await doc.save();
      return doc;
    },
    async insertMany(items) {
      const docs = [];
      for (const item of items || []) {
        const doc = wrapDoc(name, RealModel, schema, item, { isNew: true });
        await doc.save();
        docs.push(doc);
      }
      return docs;
    },
    async countDocuments(filter = {}) {
      let count = 0;
      for (const raw of store.values()) {
        if (matchesFilter(raw, filter)) count += 1;
      }
      return count;
    },
    async exists(filter = {}) {
      for (const raw of store.values()) {
        if (matchesFilter(raw, filter)) return { _id: raw._id };
      }
      return null;
    },
    async findOneAndDelete(filter = {}) {
      for (const [id, raw] of store.entries()) {
        if (matchesFilter(raw, filter)) {
          store.delete(id);
          return wrapDoc(name, RealModel, schema, structuredClone(raw));
        }
      }
      return null;
    },
    async deleteOne(filter = {}) {
      for (const [id, raw] of store.entries()) {
        if (matchesFilter(raw, filter)) {
          store.delete(id);
          return { deletedCount: 1 };
        }
      }
      return { deletedCount: 0 };
    },
    async deleteMany(filter = {}) {
      let deletedCount = 0;
      for (const [id, raw] of store.entries()) {
        if (matchesFilter(raw, filter)) {
          store.delete(id);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
    async updateMany(filter = {}, update = {}) {
      let modifiedCount = 0;
      for (const [id, raw] of store.entries()) {
        if (!matchesFilter(raw, filter)) continue;
        const copy = structuredClone(raw);
        if (update.$set) {
          for (const [k, v] of Object.entries(update.$set)) {
            setNestedValue(copy, k, v);
          }
        }
        if (update.$pull) {
          for (const [arrField, cond] of Object.entries(update.$pull)) {
            const arr = copy[arrField];
            if (Array.isArray(arr)) {
              copy[arrField] = arr.filter((el) => !matchesFilter(el, cond));
            }
          }
        }
        store.set(id, copy);
        modifiedCount += 1;
      }
      return { modifiedCount };
    },
  };
}

function createModel(name, schema) {
  const RealModel = mongoose.models[name] || mongoose.model(name, schema);
  const memApi = createInMemoryApi(name, RealModel, schema);
  modelRegistry.set(name, { RealModel, schema });

  return new Proxy(RealModel, {
    get(target, prop, receiver) {
      if (!isDbConnected() && Object.prototype.hasOwnProperty.call(memApi, prop)) {
        return memApi[prop];
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

module.exports = { createModel, isDbConnected };
