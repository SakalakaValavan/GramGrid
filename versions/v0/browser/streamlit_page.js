/* Runs app.py (its text is in app_text.js) and draws the Streamlit parts it uses.
   Like Streamlit, the whole script runs again each time a control changes. */
(function () {
  'use strict';
  const side = document.getElementById('side'), main = document.getElementById('main');
  const values = {};
  let tab = 0;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // the small part of Markdown that app.py uses: bold text and "- " list items
  function markdown(text, html) {
    const box = el('div', 'md');
    if (html) { box.classList.add('html'); box.innerHTML = text; return box; }
    const bold = escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    if (bold.startsWith('- ')) { const li = el('li'); li.innerHTML = bold.slice(2); box.append(el('ul')); box.firstChild.style.margin = '0'; box.firstChild.append(li); }
    else { const p = el('p'); p.innerHTML = bold; box.append(p); }
    return box;
  }

  const draw = {
    title: n => el('h1', '', n.text),
    header: n => el('h2', '', n.text),
    subheader: n => el('h3', '', n.text),
    divider: () => el('hr'),
    markdown: n => markdown(n.text, n.html),
    alert: n => el('div', 'alert ' + n.kind, n.text),
    metric: n => { const e = el('div', 'metric'); e.append(el('span', '', n.label), el('b', '', n.value)); return e; },
    columns: n => { const e = el('div', 'cols'); n.items.forEach(c => e.append(fill(el('div', 'col'), c.items))); return e; },
    download: n => { const e = el('a', 'dl', n.label); e.href = URL.createObjectURL(new Blob([n.data], { type: n.mime })); e.download = n.file; return e; },
    select: n => {
      const e = el('label', 'field', n.label), s = el('select');
      n.options.forEach(o => s.append(new Option(o, o, false, o === n.value)));
      s.onchange = () => { values[n.label] = s.value; run(); };
      e.append(s); return e;
    },
    slider: n => {
      const e = el('label', 'field', n.label), box = el('div', 'slide'), out = el('output'), r = el('input');
      Object.assign(r, { type: 'range', min: n.min, max: n.max, step: n.step, value: n.value });
      const show = () => {
        const at = (r.value - n.min) / (n.max - n.min);
        out.textContent = n.whole ? r.value : (+r.value).toFixed(2);
        out.style.left = `clamp(14px, calc(6px + ${at} * (100% - 12px)), calc(100% - 14px))`; r.style.setProperty('--at', at * 100 + '%');
      };
      r.oninput = show; r.onchange = () => { values[n.label] = +r.value; run(); };
      show(); box.append(out, r); e.append(box); return e;
    },
    tabs: n => {
      const box = document.createDocumentFragment(), list = el('div'), panels = n.items.map(t => fill(el('div', 'panel'), t.items));
      list.setAttribute('role', 'tablist');
      const pick = k => { tab = k; panels.forEach((p, i) => { p.hidden = i !== k; list.children[i].setAttribute('aria-selected', i === k); }); };
      n.items.forEach((t, i) => { const b = el('button', '', t.label); b.type = 'button'; b.setAttribute('role', 'tab'); b.onclick = () => pick(i); panels[i].setAttribute('role', 'tabpanel'); list.append(b); });
      box.append(list, ...panels); pick(tab); return box;
    }
  };
  function fill(box, items) { items.forEach(n => box.append(draw[n.type](n))); return box; }

  // called from Python
  window.ggValue = (label, start) => label in values ? values[label] : start;
  window.ggShow = text => {
    const page = JSON.parse(text), had = document.activeElement && document.activeElement.closest('.field'), k = had ? [...side.querySelectorAll('.field')].indexOf(had) : -1;
    side.replaceChildren(); main.replaceChildren(); fill(side, page.side); fill(main, page.main);
    if (k >= 0) side.querySelectorAll('.field')[k].querySelector('input, select').focus();
  };

  const PYTHON = `
import sys, json
from browser import window

class Box:
    """A place on the page. Everything written to it is kept in order in items."""
    open = []                      # the "with" blocks we are inside

    def __init__(self, items=None):
        self.items = [] if items is None else items

    def __enter__(self):
        Box.open.append(self)
        return self

    def __exit__(self, *error):
        Box.open.pop()

    def add(self, **part):
        (Box.open[-1] if Box.open and self is page else self).items.append(part)

    def set_page_config(self, **options):
        pass

    def title(self, text): self.add(type="title", text=text)
    def header(self, text): self.add(type="header", text=text)
    def subheader(self, text): self.add(type="subheader", text=text)
    def divider(self): self.add(type="divider")
    def write(self, text): self.add(type="markdown", text=text, html=False)
    def markdown(self, text, unsafe_allow_html=False): self.add(type="markdown", text=text, html=unsafe_allow_html)
    def metric(self, label, value): self.add(type="metric", label=label, value=value)
    def success(self, text): self.add(type="alert", kind="success", text=text)
    def info(self, text): self.add(type="alert", kind="info", text=text)
    def warning(self, text): self.add(type="alert", kind="warning", text=text)
    def error(self, text): self.add(type="alert", kind="error", text=text)

    def columns(self, count):
        boxes = [Box() for _ in range(count)]
        self.add(type="columns", items=[{"items": b.items} for b in boxes])
        return boxes

    def tabs(self, labels):
        boxes = [Box() for _ in labels]
        self.add(type="tabs", items=[{"label": l, "items": b.items} for l, b in zip(labels, boxes)])
        return boxes

    def selectbox(self, label, options, index=0):
        value = window.ggValue(label, options[index])
        self.add(type="select", label=label, options=options, value=value)
        return value

    def slider(self, label, low, high, start, step):
        whole = isinstance(start, int)
        value = (int if whole else float)(window.ggValue(label, start))
        self.add(type="slider", label=label, min=low, max=high, value=value, step=step, whole=whole)
        return value

    def download_button(self, label, data, file_name, mime):
        self.add(type="download", label=label, data=data.decode("utf-8"), file=file_name, mime=mime)

page = Box()
page.sidebar = Box()
sys.modules["streamlit"] = page

def run(*_):
    page.items, page.sidebar.items, Box.open = [], [], []
    exec(window.GG_APP_TEXT, {"__name__": "__main__"})
    window.ggShow(json.dumps({"side": page.sidebar.items, "main": page.items}))

window.ggRun = run
run()
`;
  function run() { window.ggRun(); }
  try {
    __BRYTHON__.brython({ debug: 1, indexedDB: false });
    __BRYTHON__.runPythonSource(PYTHON, 'streamlit_page');
  } catch (e) {
    main.replaceChildren(el('p', '', 'This browser could not start the page. Open it in a current Chrome, Edge, Brave or Firefox.'));
    throw e;
  }
})();
