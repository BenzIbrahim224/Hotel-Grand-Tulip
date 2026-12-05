export interface CSourceFile {
  id: string;
  name: string;
  content: string;
  isCustom: boolean;
  updatedAt: string;
}

export interface ParsedStructField {
  name: string;
  cType: string;
  arrayLength: number;
  size: number;
  offset: number;
  isPadding?: boolean;
}

export interface ParsedStruct {
  name: string;
  line: number;
  fields: ParsedStructField[];
  totalSize: number;
  alignment: number;
  rawSnippet: string;
}

export interface ParsedFunction {
  name: string;
  returnType: string;
  params: string;
  line: number;
  usesFileIO: boolean;
  usesPointers: boolean;
}

export interface ParsedFileOp {
  fileName: string;
  mode: string;
  line: number;
}

export interface ParsedDefine {
  name: string;
  value: string;
  line: number;
}

export interface ParsedCAnalysis {
  totalLines: number;
  codeLines: number;
  commentLines: number;
  headers: string[];
  defines: ParsedDefine[];
  structs: ParsedStruct[];
  functions: ParsedFunction[];
  fileOps: ParsedFileOp[];
  ioCalls: string[];
  menuLabels: string[];
  usesDynamicMemory: boolean;
  usesPointers: boolean;
  usesEnums: boolean;
}

const BASE_TYPE_SIZES: Record<string, { size: number; align: number }> = {
  char: { size: 1, align: 1 },
  'unsigned char': { size: 1, align: 1 },
  'signed char': { size: 1, align: 1 },
  bool: { size: 1, align: 1 },
  _Bool: { size: 1, align: 1 },
  short: { size: 2, align: 2 },
  'short int': { size: 2, align: 2 },
  'unsigned short': { size: 2, align: 2 },
  int: { size: 4, align: 4 },
  signed: { size: 4, align: 4 },
  unsigned: { size: 4, align: 4 },
  'unsigned int': { size: 4, align: 4 },
  float: { size: 4, align: 4 },
  long: { size: 8, align: 8 },
  'long int': { size: 8, align: 8 },
  'unsigned long': { size: 8, align: 8 },
  'long long': { size: 8, align: 8 },
  double: { size: 8, align: 8 },
  'long double': { size: 16, align: 16 },
  size_t: { size: 8, align: 8 },
  time_t: { size: 8, align: 8 },
};

function stripCommentsForParsing(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
}

function getLineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) {
    if (source[i] === '\n') line++;
  }
  return line;
}

function estimateFieldType(
  rawType: string,
  hasPointer: boolean,
  knownStructs: Map<string, { size: number; align: number }>
): { size: number; align: number } {
  if (hasPointer) return { size: 8, align: 8 };
  const normalized = rawType
    .replace(/\b(const|volatile|struct|enum|static|register)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (BASE_TYPE_SIZES[normalized]) return BASE_TYPE_SIZES[normalized];
  if (knownStructs.has(normalized)) return knownStructs.get(normalized)!;
  if (rawType.includes('enum')) return { size: 4, align: 4 };
  return { size: 4, align: 4 };
}

function resolveArrayLen(expr: string, definesMap: Map<string, number>): number {
  const clean = expr.trim();
  if (/^\d+$/.test(clean)) return Math.max(1, parseInt(clean, 10));
  if (definesMap.has(clean)) return Math.max(1, definesMap.get(clean)!);
  const simpleMul = clean.match(/^([A-Za-z_]\w*|\d+)\s*\*\s*([A-Za-z_]\w*|\d+)$/);
  if (simpleMul) {
    const a = /^\d+$/.test(simpleMul[1]) ? parseInt(simpleMul[1], 10) : (definesMap.get(simpleMul[1]) ?? 1);
    const b = /^\d+$/.test(simpleMul[2]) ? parseInt(simpleMul[2], 10) : (definesMap.get(simpleMul[2]) ?? 1);
    return Math.max(1, a * b);
  }
  return 1;
}

export function parseCCode(source: string): ParsedCAnalysis {
  const lines = source.split(/\r?\n/);
  let commentLines = 0;
  let codeLines = 0;
  let inBlockComment = false;

  for (const raw of lines) {
    const t = raw.trim();
    if (!t) continue;
    if (inBlockComment) {
      commentLines++;
      if (t.includes('*/')) inBlockComment = false;
      continue;
    }
    if (t.startsWith('/*')) {
      commentLines++;
      if (!t.includes('*/')) inBlockComment = true;
      continue;
    }
    if (t.startsWith('//')) {
      commentLines++;
      continue;
    }
    codeLines++;
  }

  const headers: string[] = [];
  const defines: ParsedDefine[] = [];
  const definesMap = new Map<string, number>();

  lines.forEach((line, idx) => {
    const inc = line.match(/^\s*#\s*include\s*([<"][^>"]+[>"])/);
    if (inc && !headers.includes(inc[1])) {
      headers.push(inc[1]);
    }
    const def = line.match(/^\s*#\s*define\s+([A-Za-z_]\w*)\s+(.+?)(?:\/\/.*|\/\*.*)?$/);
    if (def) {
      const value = def[2].trim();
      defines.push({ name: def[1], value, line: idx + 1 });
      if (/^\d+$/.test(value)) {
        definesMap.set(def[1], parseInt(value, 10));
      }
    }
  });

  const clean = stripCommentsForParsing(source);
  const structs: ParsedStruct[] = [];
  const knownStructs = new Map<string, { size: number; align: number }>();

  // Match both `typedef struct [Tag] { ... } Name;` and `struct Name { ... };`
  const structRegex = /(?:typedef\s+)?struct\s*([A-Za-z_]\w*)?\s*\{([^{}]*)\}\s*([A-Za-z_]\w*)?\s*;/g;
  let sMatch: RegExpExecArray | null;
  while ((sMatch = structRegex.exec(clean)) !== null) {
    const tag = sMatch[1]?.trim();
    const body = sMatch[2] ?? '';
    const alias = sMatch[3]?.trim();
    const name = alias || tag || `AnonymousStruct${structs.length + 1}`;
    const line = getLineNumberAt(source, sMatch.index);

    const fields: ParsedStructField[] = [];
    let offset = 0;
    let maxAlign = 1;

    const statements = body
      .split(';')
      .map((st) => st.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      const cleanStmt = stmt.replace(/\s+/g, ' ').trim();
      if (!cleanStmt || cleanStmt.startsWith('#')) continue;

      // Handle comma-separated declarations like `int roomNo, floor;`
      const firstMatch = cleanStmt.match(
        /^((?:(?:const|volatile|unsigned|signed|short|long|struct|enum)\s+)*[A-Za-z_]\w*)\s+(.+)$/
      );
      if (!firstMatch) continue;
      const baseType = firstMatch[1].trim();
      const declList = firstMatch[2].split(',');

      for (const decl of declList) {
        const d = decl.trim();
        const varMatch = d.match(/^(\*+)?\s*([A-Za-z_]\w*)((?:\[[^\]]+\])*)$/);
        if (!varMatch) continue;
        const ptr = Boolean(varMatch[1]);
        const fieldName = varMatch[2];
        const brackets = varMatch[3] || '';

        let arrayLength = 1;
        if (brackets) {
          const dims = [...brackets.matchAll(/\[([^\]]+)\]/g)];
          dims.forEach((dm) => {
            arrayLength *= resolveArrayLen(dm[1], definesMap);
          });
        }

        const { size: elemSize, align } = estimateFieldType(baseType, ptr, knownStructs);
        maxAlign = Math.max(maxAlign, align);

        const pad = offset % align === 0 ? 0 : align - (offset % align);
        if (pad > 0) {
          fields.push({
            name: `_pad_${offset}`,
            cType: `padding[${pad}]`,
            arrayLength: pad,
            size: pad,
            offset,
            isPadding: true,
          });
          offset += pad;
        }

        const fieldSize = elemSize * arrayLength;
        fields.push({
          name: brackets ? `${fieldName}${brackets}` : fieldName,
          cType: `${baseType}${ptr ? '*' : ''}${brackets}`,
          arrayLength,
          size: fieldSize,
          offset,
        });
        offset += fieldSize;
      }
    }

    const tailPad = offset % maxAlign === 0 ? 0 : maxAlign - (offset % maxAlign);
    if (tailPad > 0) {
      fields.push({
        name: `_tail_pad`,
        cType: `padding[${tailPad}]`,
        arrayLength: tailPad,
        size: tailPad,
        offset,
        isPadding: true,
      });
      offset += tailPad;
    }

    const totalSize = Math.max(offset, 1);
    knownStructs.set(name, { size: totalSize, align: maxAlign });
    if (tag) knownStructs.set(tag, { size: totalSize, align: maxAlign });

    structs.push({
      name,
      line,
      fields,
      totalSize,
      alignment: maxAlign,
      rawSnippet: source.slice(sMatch.index, sMatch.index + sMatch[0].length),
    });
  }

  // Extract C function definitions (skipping control keywords)
  const functions: ParsedFunction[] = [];
  const reserved = new Set(['if', 'for', 'while', 'switch', 'else', 'do', 'return', 'sizeof']);
  const fnRegex =
    /(?:^|\n)[ \t]*((?:(?:static|inline|extern|const|unsigned|signed|struct|long|short)\s+)*[A-Za-z_]\w*(?:\s*\*+)?)\s+([A-Za-z_]\w*)\s*\(([^;{}()]*)\)\s*\{/g;
  let fMatch: RegExpExecArray | null;
  while ((fMatch = fnRegex.exec(clean)) !== null) {
    const returnType = fMatch[1].replace(/\s+/g, ' ').trim();
    const fnName = fMatch[2].trim();
    const params = fMatch[3].replace(/\s+/g, ' ').trim() || 'void';
    if (reserved.has(fnName) || reserved.has(returnType)) continue;
    const line = getLineNumberAt(source, fMatch.index + (fMatch[0].startsWith('\n') ? 1 : 0));

    // Scan roughly the next 1600 chars inside function for file IO / pointers
    const bodyPreview = clean.slice(fMatch.index, fMatch.index + 1600);
    const usesFileIO = /\b(fopen|fread|fwrite|fprintf|fscanf|fseek|fgets|fclose)\s*\(/.test(bodyPreview);
    const usesPointers = /\*|\->|&\w+/.test(params) || /\->/.test(bodyPreview);

    functions.push({
      name: fnName,
      returnType,
      params,
      line,
      usesFileIO,
      usesPointers,
    });
  }

  // Extract fopen file targets
  const fileOps: ParsedFileOp[] = [];
  const fopenRegex = /fopen\s*\(\s*([^,]+?)\s*,\s*"([^"]+)"\s*\)/g;
  let foMatch: RegExpExecArray | null;
  while ((foMatch = fopenRegex.exec(clean)) !== null) {
    const rawName = foMatch[1].trim().replace(/^"|"$/g, '');
    const mode = foMatch[2].trim();
    const line = getLineNumberAt(source, foMatch.index);
    fileOps.push({ fileName: rawName, mode, line });
  }

  const ioFnNames = ['fopen', 'fclose', 'fread', 'fwrite', 'fprintf', 'fscanf', 'fseek', 'ftell', 'rewind', 'remove', 'rename'];
  const ioCalls = ioFnNames.filter((fn) => new RegExp(`\\b${fn}\\s*\\(`).test(clean));

  // Extract likely CLI menu strings like "1. Book a Room" or "[1] Check In"
  const menuLabels: string[] = [];
  const menuRegex = /printf\s*\(\s*"[^"]*?(?:\[\s*(\d+)\s*\]|(\d+)\s*[.):-])\s*([A-Za-z][^"\\]{2,42})/g;
  let mMatch: RegExpExecArray | null;
  while ((mMatch = menuRegex.exec(source)) !== null) {
    const num = mMatch[1] || mMatch[2];
    const label = mMatch[3].replace(/\\n.*$/, '').trim();
    const formatted = `${num}. ${label}`;
    if (label.length >= 3 && !menuLabels.includes(formatted) && menuLabels.length < 12) {
      menuLabels.push(formatted);
    }
  }

  const usesDynamicMemory = /\b(malloc|calloc|realloc|free)\s*\(/.test(clean);
  const usesPointers = /\*\s*[A-Za-z_]|\->/.test(clean);
  const usesEnums = /\benum\b/.test(clean);

  return {
    totalLines: lines.length,
    codeLines,
    commentLines,
    headers,
    defines,
    structs,
    functions,
    fileOps,
    ioCalls,
    menuLabels,
    usesDynamicMemory,
    usesPointers,
    usesEnums,
  };
}

export interface HighlightToken {
  text: string;
  kind: 'plain' | 'keyword' | 'type' | 'string' | 'comment' | 'preprocessor' | 'number' | 'func';
}

const C_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
  'continue', 'return', 'typedef', 'struct', 'enum', 'union', 'sizeof',
  'const', 'static', 'extern', 'volatile', 'goto', 'register', 'NULL', 'true', 'false',
]);

const C_TYPES = new Set([
  'void', 'int', 'char', 'float', 'double', 'long', 'short', 'unsigned',
  'signed', 'bool', 'size_t', 'FILE', 'Room', 'Booking', 'ServiceItem',
  'time_t', 'uint8_t', 'int32_t',
]);

export function tokenizeCLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const trimmed = line.trimStart();

  if (trimmed.startsWith('#')) {
    return [{ text: line, kind: 'preprocessor' }];
  }

  let i = 0;
  const n = line.length;

  while (i < n) {
    // Line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }
    // Inline block comment
    if (line[i] === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        tokens.push({ text: line.slice(i), kind: 'comment' });
        break;
      }
      tokens.push({ text: line.slice(i, end + 2), kind: 'comment' });
      i = end + 2;
      continue;
    }
    // String or char literal
    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i];
      let j = i + 1;
      while (j < n && line[j] !== quote) {
        if (line[j] === '\\') j++;
        j++;
      }
      tokens.push({ text: line.slice(i, Math.min(n, j + 1)), kind: 'string' });
      i = Math.min(n, j + 1);
      continue;
    }
    // Numbers
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
      let j = i;
      while (j < n && /[0-9a-fA-FxX._]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }
    // Identifiers
    if (/[A-Za-z_]/.test(line[i])) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (C_KEYWORDS.has(word)) {
        tokens.push({ text: word, kind: 'keyword' });
      } else if (C_TYPES.has(word)) {
        tokens.push({ text: word, kind: 'type' });
      } else if (line[j] === '(') {
        tokens.push({ text: word, kind: 'func' });
      } else {
        tokens.push({ text: word, kind: 'plain' });
      }
      i = j;
      continue;
    }

    // Other punctuation / whitespace
    let j = i + 1;
    while (
      j < n &&
      !/[A-Za-z0-9_"'/]/.test(line[j])
    ) {
      j++;
    }
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}
