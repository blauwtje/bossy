function hitsInFile(repository, file, hitsOfLine) {
  const text = repository.text(file);
  if (text.includes('\0')) return [];
  return text.split('\n').flatMap((line, index) => hitsOfLine(line)
    .map((hit) => `${repository.relative(file)}:${index + 1} ${hit}`));
}

export function textHits(repository, hitsOfLine, keep = () => true) {
  const files = repository.listedFiles(keep);
  return { hits: files.flatMap((file) => hitsInFile(repository, file, hitsOfLine)), inspected: files.length };
}
