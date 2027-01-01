// Turns a coach answer (markdown, LaTeX maths, code) into clean, safe HTML.
// Used by the chat, the discussion threads and the test explanations, so an answer looks the same everywhere.
(function (root) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function normalizeMathDelimiters(text) {
      if (!text) return '';
      let res = text;

      // 1. \[ ... \] -> $$ ... $$
      res = res.replace(/\\\[([\s\S]*?)\\\]/g, (match, formula) => `\n$$\n${formula.trim()}\n$$\n`);

      // 2. \( ... \) -> $ ... $
      res = res.replace(/\\\(([\s\S]*?)\\\)/g, (match, formula) => `$${formula.trim()}$`);

      // 3. Handle plain [ formula ] on its own line where backslashes were stripped
      res = res.replace(/(?:^|\n)\s*\[\s*([^\]\n]+(?=[=+\-^*/\\_])[^\]\n]*)\s*\]\s*(?=\n|$)/gm, (match, formula) => {
          return `\n$$\n${formula.trim()}\n$$\n`;
      });

      // 4. Handle plain ( formula ) on its own line where backslashes were stripped
      res = res.replace(/(?:^|\n)\s*\(\s*([^)\n]+(?=[=+\-^*/\\_])[^)\n]*)\s*\)\s*(?=\n|$)/gm, (match, formula) => {
          return `\n$$\n${formula.trim()}\n$$\n`;
      });

      // 5. Handle inline parenthesized equations like (f(x)=x^3-4x^2+2x-5) or bracketed equations like [ f'(x)=... ]
      res = res.replace(/\(\s*([a-zA-Z]'?\([a-zA-Z]\)\s*=[^)\n]+)\s*\)/g, (match, formula) => `$${formula.trim()}$`);
      res = res.replace(/\[\s*([a-zA-Z]'?\([a-zA-Z]\)\s*=[^\]\n]+)\s*\]/g, (match, formula) => `$$${formula.trim()}$$`);

      return res;
  }

  // Models sometimes leave marks that markdown cannot pair. Fix them before reading the markdown.
  function fixMarks(text) {
    return text.split('\n').map(line => {
      line = line.replace(/^(\s*)[•●▪◦·*]\s+/, '$1- ');
      const parts = line.split('**');
      if (parts.length > 1) {
        if (parts.length % 2 === 0) line = parts.join(''); // one of them closed nothing
        else line = parts.map((p, i) => {
          if (i % 2 === 0) return p;
          const t = p.trim();
          if (!t) return '';
          const next = parts[i + 1] || '';
          return (/^\s/.test(p) ? ' ' : '') + '**' + t + '**' + (/\s$/.test(p) || (/[:.!?)”"]$/.test(t) && /^[^\s.,;:!?)]/.test(next)) ? ' ' : '');
        }).join('');
      }
      return line;
    }).join('\n');
  }

  // Any asterisk still left in normal text is noise, except one between two numbers or letters, like 2*3.
  const sweep = html => html.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/)
    .map((p, i) => i % 2 ? p : p.replace(/(\d)\s?\*\s?(\d)/g, '$1 × $2').replace(/(^|[^\w)])\*+/g, '$1').replace(/\*+(?=[^\w(]|$)/g, '')).join('');

  function render(rawText) {
    if (!rawText) return '';
    try {
      const code = [], maths = [];
      // Code is put away first, so a $ or * inside it is never touched.
      let text = String(rawText).replace(/\r\n?/g, '\n').replace(/```[\s\S]*?(?:```|$)|`[^`\n]+`/g, c => `%%CODE_${code.push(c) - 1}%%`);
      text = normalizeMathDelimiters(text);
      text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => `%%MATH_${maths.push([m.trim(), true]) - 1}%%`);
      // $x$ is maths. "$5 and $10" is money: a space beside a $, or a number after the closing one, gives it away.
      text = text.replace(/\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/g, (_, m) => `%%MATH_${maths.push([m, false]) - 1}%%`);
      text = fixMarks(text).replace(/%%CODE_(\d+)%%/g, (_, i) => code[+i]);
      let html;
      if (typeof root.marked !== 'undefined') html = sweep(root.marked.parse(text, { breaks: true, gfm: true }));
      else html = esc(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
      if (typeof root.DOMPurify !== 'undefined' && root.DOMPurify.sanitize) html = root.DOMPurify.sanitize(html);
      else if (typeof root.marked !== 'undefined' && !root.AI_RENDER_TEST) html = esc(rawText).replace(/\n/g, '<br>'); // never show unchecked HTML
      return html.replace(/%%MATH_(\d+)%%/g, (all, i) => {
        const m = maths[+i];
        if (!m) return all;
        if (typeof root.katex !== 'undefined') {
          try { return root.katex.renderToString(m[0], { displayMode: m[1], throwOnError: false }); } catch (e) { console.error('Maths did not render', e); }
        }
        return esc(m[1] ? `$$${m[0]}$$` : `$${m[0]}$`);
      });
    } catch (e) {
      console.error('Answer did not render', e);
      return esc(rawText).replace(/\n/g, '<br>');
    }
  }
  root.studyflowRenderMarkdown = render;
  if (typeof module !== 'undefined') module.exports = render;
})(typeof window === 'undefined' ? globalThis : window);
