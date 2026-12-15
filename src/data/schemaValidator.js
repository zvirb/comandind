/**
 * Small validator for the subset of JSON Schema used by `src/data/schemas`.
 *
 * Plain logic, no dependencies, so it runs in the browser and in jest.
 * Supported keywords: type, enum, const, minimum, maximum, exclusiveMinimum,
 * exclusiveMaximum, minLength, pattern, minItems, maxItems, uniqueItems,
 * items, required, properties, additionalProperties, propertyNames.
 *
 * Project extensions:
 * - `x-ref: "<collection>"` - a string must be an id in that collection
 *   (e.g. a unit's `weapon` must exist in weapons.json). Ids are passed in
 *   `options.refs` as `{ collection: Set<string> }`.
 * - Object keys starting with `_` are comments (`_note`) and are never
 *   checked or reported as unknown.
 */

/** Readable name of a JSON value's type, for messages. */
export function typeOf(value) {
    if (value === null) return "null";
    if (Array.isArray(value)) return "array";
    if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
    return typeof value;
}

function matchesType(value, type) {
    const actual = typeOf(value);
    if (type === "number") return actual === "number" || actual === "integer";
    return actual === type;
}

/** Short printable form of a value for error messages. */
export function show(value) {
    if (value === undefined) return "nothing";
    const text = JSON.stringify(value);
    return text.length > 40 ? `${text.slice(0, 37)}...` : text;
}

function listOf(values, max = 8) {
    const items = [...values];
    const head = items.slice(0, max).join(", ");
    return items.length > max ? `${head}, ...` : head;
}

function sameValue(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Validate `value` against `schema`.
 *
 * @param {*} value
 * @param {object} schema
 * @param {object} [options]
 * @param {string} [options.path] - path prefix for messages, e.g. `main-tank`
 * @param {Object<string, Set<string>>} [options.refs] - known ids per collection
 * @returns {{path: string, message: string}[]} empty when valid
 */
export function validateSchema(value, schema, { path = "", refs = {} } = {}) {
    const errors = [];
    check(value, schema, path, refs, errors);
    return errors;
}

function check(value, schema, path, refs, errors) {
    if (!schema || typeof schema !== "object") return;
    const fail = (message) => errors.push({ path, message });

    if (schema.type !== undefined) {
        const types = Array.isArray(schema.type) ? schema.type : [schema.type];
        if (!types.some((type) => matchesType(value, type))) {
            fail(`must be ${types.map((t) => (t === "integer" ? "a whole number" : `a ${t}`)).join(" or ")}, got ${typeOf(value)} ${show(value)}`);
            return;
        }
    }

    if (schema.const !== undefined && !sameValue(value, schema.const)) {
        fail(`must be ${show(schema.const)}, got ${show(value)}`);
        return;
    }

    if (schema.enum && !schema.enum.some((option) => sameValue(option, value))) {
        fail(`must be one of ${schema.enum.map(show).join(", ")}, got ${show(value)}`);
        return;
    }

    if (typeof value === "number") {
        if (schema.minimum !== undefined && value < schema.minimum) fail(`must be at least ${schema.minimum}, got ${value}`);
        if (schema.maximum !== undefined && value > schema.maximum) fail(`must be at most ${schema.maximum}, got ${value}`);
        if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) fail(`must be more than ${schema.exclusiveMinimum}, got ${value}`);
        if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) fail(`must be less than ${schema.exclusiveMaximum}, got ${value}`);
    }

    if (typeof value === "string") {
        if (schema.minLength !== undefined && value.length < schema.minLength) {
            fail(schema.minLength === 1 ? "must not be empty" : `must be at least ${schema.minLength} characters`);
        }
        if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
            fail(`must match ${schema.pattern}, got ${show(value)}`);
        }
        if (schema["x-ref"]) checkRef(value, schema["x-ref"], refs, fail);
    }

    if (Array.isArray(value)) {
        if (schema.minItems !== undefined && value.length < schema.minItems) {
            fail(`must have at least ${schema.minItems} item${schema.minItems === 1 ? "" : "s"}, got ${value.length}`);
        }
        if (schema.maxItems !== undefined && value.length > schema.maxItems) {
            fail(`must have at most ${schema.maxItems} items, got ${value.length}`);
        }
        if (schema.uniqueItems) {
            const seen = new Set();
            for (const item of value) {
                const key = JSON.stringify(item);
                if (seen.has(key)) fail(`lists ${show(item)} more than once`);
                seen.add(key);
            }
        }
        if (schema.items) {
            value.forEach((item, index) => check(item, schema.items, `${path}[${index}]`, refs, errors));
        }
    }

    if (typeOf(value) === "object") {
        const properties = schema.properties || {};
        for (const key of schema.required || []) {
            if (value[key] === undefined) errors.push({ path: join(path, key), message: "is missing (required)" });
        }
        for (const [key, child] of Object.entries(value)) {
            if (key.startsWith("_")) continue;
            const childPath = join(path, key);
            if (schema.propertyNames) {
                const nameErrors = validateSchema(key, schema.propertyNames, { path: childPath, refs });
                for (const error of nameErrors) errors.push({ path: childPath, message: `key ${error.message}` });
            }
            if (properties[key]) {
                check(child, properties[key], childPath, refs, errors);
            } else if (schema.additionalProperties === false) {
                const known = Object.keys(properties);
                errors.push({ path: childPath, message: `is not a known field${known.length ? ` (known: ${listOf(known, 20)})` : ""}` });
            } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
                check(child, schema.additionalProperties, childPath, refs, errors);
            }
        }
    }
}

function checkRef(value, collection, refs, fail) {
    const known = refs[collection];
    if (!known || known.has(value)) return;
    fail(`refers to unknown ${collection} id ${show(value)} (known: ${listOf(known)})`);
}

function join(path, key) {
    return path ? `${path}.${key}` : key;
}
