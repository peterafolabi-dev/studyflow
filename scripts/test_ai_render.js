// npm i --no-save marked@15.0.12 katex@0.16.11 && node scripts/test_ai_render.js
// Awkward coach answers must come out clean.
globalThis.marked = require('marked').marked; globalThis.katex = require('katex'); globalThis.AI_RENDER_TEST = true;
const f = require('../static/js/ai-render.js'), a = require('assert');
const words = h => h.replace(/<span class="katex[\s\S]*?<\/span><\/span><\/span>(?:<\/span>)*/g, 'MATH').replace(/<(pre|code)[\s\S]*?<\/\1>/g, 'CODE').replace(/<[^>]+>/g, '');
let n = 0; const t = (name, input, ok) => { const h = f(input).replace(/ {2,}(?=\S)/g, ' '); n++; a.ok(ok(h, words(h)), name + '\n' + h); };
t('star bullets', '* one\n* two', h => h.includes('<ul>') && h.match(/<li>/g).length === 2);
t('dot bullets', '• one\n• two', h => h.match(/<li>/g).length === 2);
t('bold touching the next word', '**Front:**What is a cell?', h => h.includes('<strong>Front:</strong> What'));
t('spaces inside bold', 'This is ** very important ** now', h => h.includes('<strong>very important</strong> now'));
t('bold that never closes', '**Note: read this', (h, w) => !w.includes('*'));
t('bold in quotes', 'The word **"photosynthesis"**means', h => h.includes('<strong>&quot;photosynthesis&quot;</strong> means') || h.includes('<strong>"photosynthesis"</strong> means'));
t('inline maths', 'So $x^2 + 1$ grows', h => h.includes('katex'));
t('maths with stars', 'Take $a * b$ and $c^*$ now', (h, w) => h.includes('katex') && !w.includes('*'));
t('block maths', 'Then\n\n$$\\int x\\,dx = \\frac{x^2}{2} + C$$', h => h.includes('katex-display'));
t('bracket maths', 'Then \\(y = 2x\\) and \\[z = 3\\]', h => (h.match(/class="katex"/g) || []).length === 2);
t('dollars are money', 'It costs $5 and $10 today', h => !h.includes('katex') && h.includes('$5 and $10'));
t('one dollar sign', 'Pay $20 first', h => h.includes('$20'));
t('dollar in code', '```bash\necho $HOME $PATH\n```', h => h.includes('echo $HOME $PATH') && !h.includes('katex'));
t('stars in code', 'Use `a ** b` or\n\n```python\nx = 2 ** 3\n* y\n```', h => h.includes('a ** b') && h.includes('x = 2 ** 3\n* y'));
t('times sign', '3 * 4 = 12', (h, w) => w.includes('3 × 4'));
t('variables', 'area = l*w', (h, w) => w.includes('l*w'));
t('numbered steps', '1. First\n2. Second\n   - small', h => h.includes('<ol>') && h.includes('<ul>'));
t('table', '| A | B |\n|---|---|\n| 1 | **2** |', h => h.includes('<table>') && h.includes('<strong>2</strong>'));
t('italics stay', 'This is *really* true', h => h.includes('<em>really</em>'));
t('two bold parts', '**A** and **B**', h => h.includes('<strong>A</strong> and <strong>B</strong>'));
t('bold then comma', '**Ohm**, then', h => h.includes('<strong>Ohm</strong>, then'));
for (let i = 0; i < 5000; i++) { const s = Array.from({ length: 25 }, () => '*_ \nab1-.'[Math.floor(Math.random() * 9)]).join(''), w = words(f(s)); a.ok(!/(^|[^\w)])\*|\*($|[^\w(])/.test(w), JSON.stringify(s) + ' => ' + w); }
console.log(n + ' answers and 5,000 random ones are clean');
