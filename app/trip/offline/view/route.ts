import { offlineKey } from "@/lib/trip/offline";

// The worker stores only this static reader. User data never enters a response.
export function GET() {
  return new Response(`<!doctype html><html lang="ru"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex,nofollow"><title>Поездка без сети · Weekend Compass</title>
    <style>body{font:17px/1.5 system-ui;color:#18372d;margin:auto;max-width:38rem;padding:1rem;overflow-wrap:anywhere}
    h2{font-size:1.2rem;border-top:1px solid #bbc9bf;padding-top:1rem}
    button{font:inherit;background:#18372d;color:white;border:0;border-radius:10px;padding:14px}</style>
    </head><body><main><h1>Поездка без сети</h1><p role="status" id="message"></p>
    <article></article><button hidden>Удалить с устройства</button></main>
    <script>
    const key=${JSON.stringify(offlineKey)}, message=document.getElementById('message');
    const article=document.querySelector('article'), button=document.querySelector('button');
    function line(tag,text) {
      const node=document.createElement(tag); node.textContent=text; article.append(node);
    }
    function render() {
      article.replaceChildren(); button.hidden=true;
      try {
        const raw=localStorage.getItem(key);
        if(!raw){message.textContent='Сохранённой поездки нет.';return;}
        button.hidden=false;
        const data=JSON.parse(raw);
        message.textContent='Сохранено: '+new Date(data.savedAt).toLocaleString('ru-RU')+
          '. Карта и навигация требуют интернета. Расписание, цены и прогноз не обновляются.';
        line('h2',data.title+' · '+data.date);
        for(const section of data.sections){
          line('h2',section.heading); for(const text of section.lines) line('p',text);
        }
      }catch{message.textContent='Не удалось прочитать сохранённую программу.';}
    }
    button.onclick=()=>{try{localStorage.removeItem(key);render()}catch{message.textContent='Не удалось удалить программу.'}};
    window.addEventListener('storage',render);window.addEventListener('pageshow',render);render();
    </script></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
