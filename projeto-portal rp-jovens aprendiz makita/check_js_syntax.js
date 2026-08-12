const fs = require('fs');

const htmlContent = fs.readFileSync('/home/promotoria_mkta/dev-2026/projeto-portal rp-jovens aprendiz makita/index.html', 'utf8');

const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
let match;
let count = 0;

while ((match = scriptRegex.exec(htmlContent)) !== null) {
  count++;
  const jsCode = match[1];
  try {
    new Function(jsCode);
    console.log(`Script block #${count} compiled successfully without syntax errors!`);
  } catch (err) {
    console.error(`SyntaxError in script block #${count}:`, err.message);
    
    // Find line number by splitting lines
    const lines = jsCode.split('\n');
    for (let i = 0; i < lines.length; i++) {
      try {
        new Function(lines.slice(0, i + 1).join('\n'));
      } catch (e) {
        if (!e.message.includes('Unexpected end of input') && !e.message.includes('missing ) after argument list')) {
          console.error(`Possible syntax error near line ${i + 1}:`, lines[i]);
        }
      }
    }
  }
}
