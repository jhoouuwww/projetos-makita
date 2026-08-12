const fs = require('fs');

const html = fs.readFileSync('/home/promotoria_mkta/dev-2026/projeto-portal rp-jovens aprendiz makita/index.html', 'utf8');
const lines = html.split('\n');

lines.forEach((line, i) => {
    const ticks = (line.match(/`/g) || []).length;
    if (ticks % 2 !== 0) {
        console.log(`Line ${i + 1}: (${ticks} backticks) -> ${line}`);
    }
});
