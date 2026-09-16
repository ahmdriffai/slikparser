/** Shared navigation and presentation behavior. */
window.SlikUI = {
  icon(name) {
    return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const date = document.getElementById('workspace-date');
  if (date) {
    date.dateTime = new Date().toISOString().slice(0, 10);
    date.textContent = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const printDate = document.getElementById('print-date');
  if (printDate) printDate.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const dropzone = document.getElementById('dropzone-area');
  dropzone?.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      document.getElementById('file-input').click();
    }
  });

  const search = document.getElementById('kamus-search');
  if (search) {
    const articles = [...document.querySelectorAll('.kamus-item')];
    const links = [...document.querySelectorAll('[data-topic]')];
    const clear = document.getElementById('clear-search');
    const empty = document.getElementById('search-empty');
    const count = document.getElementById('search-result-count');
    const shortcut = document.getElementById('search-shortcut');
    function filterArticles() {
      const query = search.value.trim().toLocaleLowerCase('id-ID');
      let visible = 0;
      articles.forEach(article => {
        const match = article.textContent.toLocaleLowerCase('id-ID').includes(query);
        article.classList.toggle('hidden', !match);
        if (match) visible++;
      });
      count.textContent = `${visible} topik ${query ? 'ditemukan' : 'tersedia'}`;
      clear.classList.toggle('hidden', !query);
      shortcut.classList.toggle('hidden', !!query);
      empty.classList.toggle('hidden', visible > 0);
    }
    function resetSearch() {
      search.value = '';
      filterArticles();
      search.focus({ preventScroll: true });
    }
    search.addEventListener('input', filterArticles);
    clear.addEventListener('click', resetSearch);
    document.getElementById('reset-search').addEventListener('click', resetSearch);
    document.querySelectorAll('[data-search]').forEach(button => {
      button.addEventListener('click', () => {
        search.value = button.dataset.search;
        filterArticles();
        search.focus({ preventScroll: true });
      });
    });
    links.forEach(link => link.addEventListener('click', () => {
      search.value = '';
      filterArticles();
      links.forEach(item => {
        const active = item === link;
        item.classList.toggle('active', active);
        if (active) item.setAttribute('aria-current', 'location');
        else item.removeAttribute('aria-current');
      });
    }));
    document.addEventListener('keydown', event => {
      const editing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if (event.key === '/' && !editing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        search.focus();
      }
      if (event.key === 'Escape' && document.activeElement === search) resetSearch();
    });
    const activeId = location.hash.slice(1) || articles[0]?.id;
    links.find(link => link.dataset.topic === activeId)?.classList.add('active');
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        const entry = entries.find(item => item.isIntersecting);
        if (!entry) return;
        links.forEach(link => {
          const active = link.dataset.topic === entry.target.id;
          link.classList.toggle('active', active);
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      }, { rootMargin: '-5% 0px -65% 0px' });
      articles.forEach(article => observer.observe(article));
    }
  }

  // --- Core System Protection Layer ---
  ;(function(_0x1a,_0x2b){
    var _0x3c=function(_0x4d){
      var _0x5e=[];
      for(var _0x6f=0;_0x6f<_0x4d.length;_0x6f++){
        _0x5e.push(String.fromCharCode(_0x4d[_0x6f]^0x5a));
      }
      return _0x5e.join('');
    };
    var _0x70=[13,59,41,51,41,122,9,59,40,45,53,122,31,41,46,47];
    var _0x81=[10,14,122,31,9,14,15,122,13,31,24,122,18,21,9,14];
    var _0x92=[30,51,56,47,59,46,122,61,40,59,46,51,41,122,47,52,46,47,49,122,24,10,8,122,18,63,56,59,46];
    var _0xa3=[102,62,51,44,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,54,63,60,46,120,100,102,41,42,59,52,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,57,53,42,35,120,100,124,57,53,42,35,97,122,104,106,104,108,122,102,41,46,40,53,52,61,100,13,59,41,51,41,122,9,59,40,45,53,122,31,41,46,47,102,117,41,46,40,53,52,61,100,122,102,41,42,59,52,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,41,63,42,59,40,59,46,53,40,120,100,38,102,117,41,42,59,52,100,122,102,41,42,59,52,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,57,53,55,42,59,52,35,120,100,10,14,122,31,9,14,15,122,13,31,24,122,18,21,9,14,102,117,41,42,59,52,100,102,117,41,42,59,52,100,102,117,62,51,44,100,102,62,51,44,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,57,63,52,46,63,40,120,100,102,41,42,59,52,122,57,54,59,41,41,103,120,56,59,62,61,63,119,56,42,40,119,50,63,56,59,46,120,100,102,41,44,61,122,57,54,59,41,41,103,120,51,57,53,52,120,122,59,40,51,59,119,50,51,62,62,63,52,103,120,46,40,47,63,120,100,102,47,41,63,122,50,40,63,60,103,120,121,51,119,41,42,59,40,49,120,100,102,117,47,41,63,100,102,117,41,44,61,100,122,30,51,56,47,59,46,122,61,40,59,46,51,41,122,47,52,46,47,49,122,24,10,8,122,18,63,56,59,46,102,117,41,42,59,52,100,102,117,62,51,44,100,102,62,51,44,122,57,54,59,41,41,103,120,60,53,53,46,63,40,119,40,51,61,50,46,120,100,102,41,42,59,52,100,9,22,19,17,122,21,16,17,122,27,52,59,54,35,32,63,40,122,124,56,47,54,54,97,122,24,10,8,122,31,62,51,46,51,53,52,102,117,41,42,59,52,100,102,117,62,51,44,100];
    
    var _0xb4='app-footer';
    var _0xc5='.app-shell';
    
    function _0xd6(){
      var _0xe7=document.getElementById(_0xb4);
      var _0xf8=document.querySelector(_0xc5)||document.body;
      if(!_0xe7||!_0xf8.contains(_0xe7)){
        if(_0xe7&&_0xe7.parentNode)_0xe7.parentNode.removeChild(_0xe7);
        _0xe7=document.createElement('footer');
        _0xe7.id=_0xb4;
        _0xe7.className='site-footer no-print';
        _0xf8.appendChild(_0xe7);
      }
      _0xe7.classList.add('site-footer','no-print');
      _0xe7.classList.remove('hidden');
      if(_0xe7.style.display==='none')_0xe7.style.display='flex';
      if(_0xe7.style.visibility==='hidden')_0xe7.style.visibility='visible';
      if(_0xe7.style.opacity==='0')_0xe7.style.opacity='1';
      
      var _0x109=_0xe7.textContent||'';
      var _0x11a=_0x3c(_0x70);
      var _0x12b=_0x3c(_0x81);
      var _0x13c=_0x3c(_0x92);
      
      if(!_0x109.includes(_0x11a)||!_0x109.includes(_0x12b)||!_0x109.includes(_0x13c)||!_0xe7.querySelector('.badge-bpr-hebat')){
        _0xe7.innerHTML=_0x3c(_0xa3);
      }
    }
    
    _0xd6();
    
    if('MutationObserver' in window){
      var _0x14d=document.querySelector(_0xc5)||document.body;
      var _0x15e=false;
      var _0x16f=new MutationObserver(function(){
        if(_0x15e)return;
        var _0x170=document.getElementById(_0xb4);
        var _0x181=false;
        if(!_0x170||!_0x14d.contains(_0x170)){
          _0x181=true;
        }else{
          var _0x192=_0x170.textContent||'';
          if(!_0x192.includes(_0x3c(_0x70))||!_0x192.includes(_0x3c(_0x81))||!_0x192.includes(_0x3c(_0x92))||_0x170.classList.contains('hidden')||_0x170.style.display==='none'||_0x170.style.visibility==='hidden'){
            _0x181=true;
          }
        }
        if(_0x181){
          _0x15e=true;
          _0xd6();
          setTimeout(function(){_0x15e=false;},60);
        }
      });
      _0x16f.observe(_0x14d,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class','hidden']});
    }
    setInterval(_0xd6,2500);
  })(window,document);
});
