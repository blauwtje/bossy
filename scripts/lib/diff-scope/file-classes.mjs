import path from 'node:path';

export const CATEGORY_NAMES = ['ui', 'api', 'logic', 'test', 'config', 'docs'];

const CATEGORY_RULES = [
  ['docs', /\.(?:mdx?|txt|rst|adoc)$|(?:^|\/)LICENSE[^/]*$|(?:^|\/)docs\//],
  ['test', /(?:^|\/)(?:tests?|__tests__|e2e|spec)\/|\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(?:^|\/)test_[^/]*\.py$|_test\.(?:py|go)$/],
  ['config', /(?:^|\/)package\.json$|\.lockb?$|-lock\.(?:json|yaml)$|(?:^|\/)go\.sum$|\.config\.[^/]+$|(?:^|\/)tsconfig[^/]*\.json$|^\.github\/|(?:^|\/)\.[^/]*$|\.(?:json|ya?ml|toml|ini)$|(?:^|\/)(?:Dockerfile|Makefile)$/],
  ['api', /(?:^|\/)(?:api|server|handlers|controllers|graphql|trpc|endpoints)\/|(?:^|\/)\+server\.|\.(?:proto|graphql|gql)$|openapi/i],
  ['ui', /\.(?:tsx|jsx|vue|svelte|astro|s?css|sass|less|html)$|(?:^|\/)(?:components|pages|app|views|layouts|routes|ui|styles)\//]
];

const BOUNDARY_RULES = [
  ['auth', /^(?:auth[nz]?|authentication|authorization|login|logout|sessions?|oauth|jwt|tokens?|passwords?|permissions?|rbac|acl)$/],
  ['secrets', /^(?:secrets?|credentials?|env)$/],
  ['stored-format', /^(?:migrations?|schemas?|sql|prisma)$/],
  ['money', /^(?:payments?|billing|stripe|invoices?|fees?|pric(?:e|es|ing)|discounts?|refunds?)$/],
  ['security', /^(?:security|csrf|cors|crypto|sanitize[rs]?)$/],
  ['input', /^(?:inputs?|parsers?|validat(?:e|es|ion|ors?)|uploads?|webhooks?)$/]
];

const WORD_SPLIT = /[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/;
const STYLE_FILE = /\.(?:css|s[ac]ss|less)(?:\.map)?$/;
const DESIGN_WORD = /^(?:design|themes?|styles?|colou?rs?|dark|light|brand|typography|spacing)$/;
const TOKEN_WORD = /^tokens?$/;
const UI_ELEMENT_WORD = /^inputs?$/;
const COMPONENT_FILE = /\.(?:tsx|jsx|vue|svelte|astro)$/;
const TEST_NAME = /\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(?:^|\/)test_[^/]*\.py$|_test\.(?:py|go)$|(?:^|\/)__tests__\//;
const SCAFFOLD_ONLY_TEST = /(?:^|\/)evals\/[^/]+\/hidden\//;
const DATA_FILE = /\.(?:jsonl?|csv|tsv|svg|snap|map|png|jpe?g|gif|webp|ico)$|(?:^|\/)go\.sum$/;
const PLAYWRIGHT_CONFIG = /^playwright\.config\.(?:ts|js|mjs|cjs)$/;
export const CODE_FILE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;
export const LOCKFILE = /\.lockb?$|-lock\.(?:json|yaml)$/;
export const categoryOf = (file) => CATEGORY_RULES.find(([, pattern]) => pattern.test(file))?.[0] ?? 'logic';
export const isTestName = (file) => TEST_NAME.test(file) && !SCAFFOLD_ONLY_TEST.test(file);
export const isPlaywrightConfig = (file) => PLAYWRIGHT_CONFIG.test(path.posix.basename(file));
export const holdsBehaviour = (file) => file.category !== 'docs' && !DATA_FILE.test(file.path) && !LOCKFILE.test(file.path);

export function boundariesOf(files) {
  return files
    .filter((file) => file.category !== 'test' && file.category !== 'docs' && !STYLE_FILE.test(file.path))
    .flatMap((file) => {
      const pathWords = file.path.split(WORD_SPLIT).map((word) => word.toLowerCase());
      const isDesignTokenFile = file.path.endsWith('.json') && pathWords.some((word) => DESIGN_WORD.test(word));
      const words = pathWords
        .filter((word) => file.category !== 'ui' || !COMPONENT_FILE.test(file.path) || !UI_ELEMENT_WORD.test(word))
        .filter((word) => !isDesignTokenFile || !TOKEN_WORD.test(word));
      return BOUNDARY_RULES.filter(([, pattern]) => words.some((word) => pattern.test(word))).map(([kind]) => ({ path: file.path, kind }));
    });
}
