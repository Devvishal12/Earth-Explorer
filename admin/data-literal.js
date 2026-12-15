// Reads and writes the JS/JSON data literals used by the site's maps and place
// catalogs. It parses values with their source offsets, so the admin page can
// replace, add or remove one record without touching the rest of the file.

export class Raw {
  constructor(name) {
    this.name = name;
  }
}

export function parseLiteral(source, start = 0) {
  let i = start;
  const fail = message => {
    throw new Error(message + ' near character ' + i);
  };

  function space() {
    for (;;) {
      while (i < source.length && /\s/.test(source[i])) i++;
      if (source.startsWith('//', i)) {
        const next = source.indexOf('\n', i);
        i = next < 0 ? source.length : next + 1;
        continue;
      }
      if (source.startsWith('/*', i)) {
        const next = source.indexOf('*/', i + 2);
        if (next < 0) fail('Unclosed comment');
        i = next + 2;
        continue;
      }
      return;
    }
  }

  function readString() {
    const quote = source[i++];
    let text = '';
    while (i < source.length) {
      const character = source[i++];
      if (character === quote) return text;
      if (character !== '\\') {
        text += character;
        continue;
      }
      const escape = source[i++];
      if (escape === 'n') text += '\n';
      else if (escape === 't') text += '\t';
      else if (escape === 'r') text += '\r';
      else if (escape === 'b') text += '\b';
      else if (escape === 'f') text += '\f';
      else if (escape === 'v') text += '\v';
      else if (escape === '0') text += '\0';
      else if (escape === 'u') {
        text += String.fromCharCode(parseInt(source.slice(i, i + 4), 16));
        i += 4;
      } else if (escape === '\n') {
        // Line continuation.
      } else text += escape;
    }
    return fail('Unclosed string');
  }

  function readNumber() {
    const match = /^-?(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(source.slice(i));
    if (!match) fail('Invalid number');
    i += match[0].length;
    return match[0];
  }

  function value() {
    space();
    const startPos = i;
    const character = source[i];
    if (character === '{') {
      i++;
      const props = [];
      for (;;) {
        space();
        if (source[i] === '}') {
          i++;
          return {kind: 'object', props, start: startPos, end: i};
        }
        let key;
        if (source[i] === "'" || source[i] === '"') key = readString();
        else if (/[A-Za-z_$]/.test(source[i])) {
          const match = /^[A-Za-z_$][\w$]*/.exec(source.slice(i));
          key = match[0];
          i += match[0].length;
        } else if (/[-0-9.]/.test(source[i])) key = readNumber();
        else fail('Expected property name');
        space();
        if (source[i] !== ':') fail('Expected :');
        i++;
        const propValue = value();
        props.push({key, value: propValue});
        space();
        if (source[i] === ',') {
          i++;
          continue;
        }
        if (source[i] === '}') {
          i++;
          return {kind: 'object', props, start: startPos, end: i};
        }
        fail('Expected , or }');
      }
    }
    if (character === '[') {
      i++;
      const items = [];
      for (;;) {
        space();
        if (source[i] === ']') {
          i++;
          return {kind: 'array', items, start: startPos, end: i};
        }
        items.push(value());
        space();
        if (source[i] === ',') {
          i++;
          continue;
        }
        if (source[i] === ']') {
          i++;
          return {kind: 'array', items, start: startPos, end: i};
        }
        fail('Expected , or ]');
      }
    }
    if (character === "'" || character === '"') {
      const text = readString();
      return {kind: 'string', value: text, start: startPos, end: i};
    }
    if (character === '`') fail('Template strings are not supported in this editor');
    if (character !== undefined && /[-0-9.]/.test(character)) {
      const raw = readNumber();
      return {kind: 'number', raw, start: startPos, end: i};
    }
    if (character !== undefined && /[A-Za-z_$]/.test(character)) {
      const match = /^[A-Za-z_$][\w$]*/.exec(source.slice(i));
      i += match[0].length;
      if (match[0] === 'true' || match[0] === 'false') {
        return {kind: 'boolean', value: match[0] === 'true', start: startPos, end: i};
      }
      if (match[0] === 'null') return {kind: 'null', start: startPos, end: i};
      return {kind: 'raw', name: match[0], start: startPos, end: i};
    }
    return fail('Unexpected character');
  }

  return value();
}

export function toValue(node) {
  switch (node.kind) {
    case 'string': return node.value;
    case 'number': return Number(node.raw);
    case 'boolean': return node.value;
    case 'null': return null;
    case 'raw': return new Raw(node.name);
    case 'array': return node.items.map(toValue);
    case 'object': {
      const object = {};
      for (const prop of node.props) object[prop.key] = toValue(prop.value);
      return object;
    }
    default: throw new Error('Unknown literal node');
  }
}

export function locateDataset(code, group) {
  if (group.json && !group.name) {
    const root = parseLiteral(code, 0);
    if (root.kind !== 'array') throw new Error('Expected a JSON array at the top of the file.');
    return root;
  }
  if (group.json) {
    const root = parseLiteral(code, 0);
    if (root.kind !== 'object') throw new Error('Expected a JSON object at the top of the file.');
    const prop = root.props.find(entry => entry.key === group.name);
    if (!prop) throw new Error('Could not find "' + group.name + '" in the file.');
    return prop.value;
  }
  const pattern = new RegExp('(?:export\\s+)?(?:const|let|var)\\s+' + group.name + '\\s*=\\s*');
  const match = pattern.exec(code);
  if (!match) throw new Error('Could not find "' + group.name + '" in the file.');
  return parseLiteral(code, match.index + match[0].length);
}

export function jsQuote(text) {
  return "'" + text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029') + "'";
}

const identifierKey = /^[A-Za-z_$][\w$]*$/;

function keyText(key, json) {
  return json ? JSON.stringify(key) : identifierKey.test(key) ? key : jsQuote(key);
}

export function serialize(value, {json = false, level = 0} = {}) {
  const pad = depth => '  '.repeat(depth);
  if (value instanceof Raw) return value.name;
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'string') return json ? JSON.stringify(value) : jsQuote(value);
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new Error('Invalid number: ' + value);
    return String(value);
  }
  if (type === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    const flat = value.every(item => item === null ||
      ['string', 'number', 'boolean'].includes(typeof item) || item instanceof Raw);
    if (flat) return '[' + value.map(item => serialize(item, {json, level})).join(json ? ',' : ', ') + ']';
    return '[\n' + value.map(item => pad(level + 1) + serialize(item, {json, level: level + 1})).join(',\n') +
      '\n' + pad(level) + ']';
  }
  if (type === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) return '{}';
    return '{\n' + entries.map(([key, item]) =>
      pad(level + 1) + keyText(key, json) + ': ' + serialize(item, {json, level: level + 1})
    ).join(',\n') + '\n' + pad(level) + '}';
  }
  throw new Error('Unsupported value type');
}

export function serializeCompact(value, json = false) {
  if (value instanceof Raw) return value.name;
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'string') return json ? JSON.stringify(value) : jsQuote(value);
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new Error('Invalid number: ' + value);
    return String(value);
  }
  if (type === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) return '[' + value.map(item => serializeCompact(item, json)).join(',') + ']';
  if (type === 'object') {
    return '{' + Object.entries(value)
      .map(([key, item]) => keyText(key, json) + ':' + serializeCompact(item, json)).join(',') + '}';
  }
  throw new Error('Unsupported value type');
}

export function addToArray(code, arrayNode, text) {
  const last = arrayNode.items[arrayNode.items.length - 1];
  if (!last) {
    const position = arrayNode.end - 1;
    const inserted = '\n  ' + text + '\n';
    return code.slice(0, position) + inserted + code.slice(position);
  }
  return code.slice(0, last.end) + ',\n  ' + text + code.slice(last.end);
}

export function removeFromArray(code, node) {
  const start = node.start;
  let end = node.end;
  let lineStart = code.lastIndexOf('\n', start - 1) + 1;
  const before = code.slice(lineStart, start);
  if (/^[ \t]*$/.test(before)) {
    let cursor = end;
    while (code[cursor] === ' ' || code[cursor] === '\t') cursor++;
    if (code[cursor] === ',') cursor++;
    while (code[cursor] === ' ' || code[cursor] === '\t' || code[cursor] === '\r') cursor++;
    if (code[cursor] === '\n' || cursor >= code.length) {
      return code.slice(0, lineStart) + code.slice(code[cursor] === '\n' ? cursor + 1 : cursor);
    }
  }
  let cursor = end;
  while (code[cursor] === ' ' || code[cursor] === '\t') cursor++;
  if (code[cursor] === ',') {
    cursor++;
    while (code[cursor] === ' ' || code[cursor] === '\t') cursor++;
    return code.slice(0, start) + code.slice(cursor);
  }
  let beforeCursor = start;
  while (beforeCursor > 0 && (code[beforeCursor - 1] === ' ' || code[beforeCursor - 1] === '\t')) beforeCursor--;
  if (code[beforeCursor - 1] === ',') {
    let removeStart = beforeCursor - 1;
    while (removeStart > 0 && (code[removeStart - 1] === ' ' || code[removeStart - 1] === '\t')) removeStart--;
    return code.slice(0, removeStart) + code.slice(end);
  }
  return code.slice(0, start) + code.slice(end);
}
