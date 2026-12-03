// The second local review server serves the last compiled snapshot on its own origin.
// Keep its storage, API requests, query string and current screen on that origin.
const snapshot=import.meta.env.DEV && location.port==='5199'
  && ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  && !location.pathname.startsWith('/dist/');

async function start(){
  if(snapshot){
    const url=new URL('/dist/index.html',location.href);
    const response=await fetch(url,{cache:'no-store'}).catch(()=>null);
    if(response?.ok && (await response.text()).includes('./assets/')){
      url.search=location.search;
      url.hash=location.hash;
      location.replace(url);
      return;
    }
  }
  await import('./main');
}
void start();
