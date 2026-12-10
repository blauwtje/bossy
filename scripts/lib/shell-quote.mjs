const PLAIN_WINDOWS_WORD = /^[\w@+=:,./\\-]+$/;
const CMD_METACHARACTER = /[()%!^"<>&|]/g;

function quoteWindowsWord(word) {
  if (PLAIN_WINDOWS_WORD.test(word)) return word;
  const quoted = `"${word.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`;
  return quoted.replace(CMD_METACHARACTER, '^$&');
}

export function quoteWord(word, isWindows) {
  return isWindows ? quoteWindowsWord(word) : `'${word.replaceAll("'", "'\\''")}'`;
}
