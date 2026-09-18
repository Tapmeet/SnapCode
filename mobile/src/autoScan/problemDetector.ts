export type ProblemAnalysis = {
  normalizedText: string;
  problemText: string;
  likelyProgrammingProblem: boolean;
  score: number;
};

const PROBLEM_KEYWORDS = [
  'write a function',
  'implement',
  'return',
  'given',
  'input',
  'output',
  'example',
  'examples',
  'constraint',
  'constraints',
  'array',
  'string',
  'integer',
  'number',
  'function',
  'class',
  'method',
  'algorithm',
  'complexity',
  'test case',
  'expected',
  'result',
];

const CODE_LINE_PATTERNS = [
  /^\s*(import|export|const|let|var|function|class|interface|type|public|private|protected|package)\b/i,
  /[{};]|=>/,
  /^\s*\/\//,
];

export function normalizeOcrText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”‘’]/g, "'")
    .replace(/[^a-z0-9_+\-*/<>=()[\]{}.,:'"\n\s]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function looksLikeNaturalLanguage(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 18) return false;
  if (CODE_LINE_PATTERNS.some(pattern => pattern.test(trimmed))) return false;

  const words = trimmed.match(/[a-zA-Z]{2,}/g) ?? [];
  return words.length >= 4;
}

export function extractProblemText(text: string): string {
  const normalized = normalizeOcrText(text);
  const naturalLanguageLines = normalized
    .split('\n')
    .filter(looksLikeNaturalLanguage)
    .slice(0, 30);

  if (naturalLanguageLines.length >= 2) {
    return naturalLanguageLines.join(' ').slice(0, 2400);
  }

  // OCR order can be imperfect. Falling back to the first part of the screen
  // is still useful for detecting that a new prompt replaced the old one.
  return normalized.slice(0, 2400);
}

function tokenSet(text: string): Set<string> {
  return new Set(
    normalizeOcrText(text)
      .split(/\s+/)
      .filter(token => token.length >= 2)
  );
}

export function textSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;

  const left = tokenSet(a);
  const right = tokenSet(b);
  if (left.size === 0 || right.size === 0) return 0;

  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }

  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function analyzeProblemText(text: string): ProblemAnalysis {
  const normalizedText = normalizeOcrText(text);
  const problemText = extractProblemText(normalizedText);

  let score = 0;
  for (const keyword of PROBLEM_KEYWORDS) {
    if (problemText.includes(keyword)) score += 1;
  }

  if (/\b(o\(|time complexity|space complexity)\b/i.test(problemText)) score += 2;
  if (/\b\d+\s*(<=|<|>|>=)\s*[a-z_]/i.test(problemText)) score += 1;
  if (normalizedText.length >= 180) score += 1;

  return {
    normalizedText,
    problemText,
    score,
    likelyProgrammingProblem: problemText.length >= 100 && score >= 2,
  };
}

export function isSameProblem(a: string, b: string): boolean {
  return textSimilarity(a, b) >= 0.58;
}

export function isSameView(a: string, b: string): boolean {
  return textSimilarity(a, b) >= 0.8;
}
