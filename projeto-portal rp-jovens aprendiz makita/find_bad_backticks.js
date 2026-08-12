const fs = require('fs');

const html = fs.readFileSync('/home/promotoria_mkta/dev-2026/projeto-portal rp-jovens aprendiz makita/index.html', 'utf8');

const lines = html.split('\n');
let inBacktick = false;
let openLine = -1;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    if (line[j] === '`' && (j === 0 || line[j - 1] !== '\\')) {
      inBacktick = !inBacktick;
      if (inBacktick) {
        openLine = i + 1;
      } else {
        openLine = -1;
      }
    }
  }
}

if (inBacktick) {
  console.log(`THE UNCLOSED BACKTICK STARTED AT LINE ${openLine}!`);
} else {
  console.log("All backticks match!");
}
