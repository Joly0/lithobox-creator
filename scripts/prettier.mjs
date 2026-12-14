// Layout for the feedback pilot. Load explicitly so editors leave other files alone.
export default {
  // Indent each level by two spaces. Larger values make nested code wider.
  // Change this together with the project's indentation convention.
  tabWidth: 2,
  // Prefer a line break around 120 columns. Lower values wrap sooner.
  // Adjust only after reviewing the diff on the files in the pilot.
  printWidth: 120,

  // Punctuation
  // Prefer single quotes for strings. Switch to false if the project
  // adopts double quotes as its default.
  singleQuote: true,
  // End statements with semicolons. Disable only when adopting
  // automatic semicolon insertion across the checked files.
  semi: true,
  // Include final commas in multiline lists, including function calls.
  // Use 'es5' if older parsers need to read these files.
  trailingComma: 'all',
  // Keep parentheses even around one arrow parameter.
  // Use 'avoid' if short callbacks should omit them where possible.
  arrowParens: 'always',
};
