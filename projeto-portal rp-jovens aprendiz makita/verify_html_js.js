const fs = require('fs');
const { execSync } = require('child_process');

const html = fs.readFileSync('/home/promotoria_mkta/dev-2026/projeto-portal rp-jovens aprendiz makita/index.html', 'utf8');

const match = html.match(/<script type="module">([\s\S]*?)<\/script>/i);
if (match) {
  fs.writeFileSync('temp_module.js', match[1]);
  try {
    execSync('node --check temp_module.js');
    console.log('✅ temp_module.js passed syntax check cleanly!');
  } catch (err) {
    console.error('❌ Syntax error in temp_module.js:', err.message);
  } finally {
    try { fs.unlinkSync('temp_module.js'); } catch (e) {}
  }
}
