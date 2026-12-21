// Only connect after an explicit join. No member data in the URL, storage or guide APIs.
const service = 'wss://utsc-campus-live.molastria.workers.dev/v1/rooms/';
export const validRoom = room => /^(campus|[a-f0-9]{12})$/.test(room);
export const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('');

export function connectCampus(room, profile, receive, status) {
  if (!validRoom(room)) throw new Error('Invalid room');
  let socket, deadline, heartbeat, retry, closing = false, joined = false, welcome = false, attempt = 0, lastSeen, selfId;
  function send(msg) {
    if (!welcome || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 16384) return false;
    socket.send(JSON.stringify(msg));
    return true;
  }
  function clear() {
    clearTimeout(deadline);
    clearInterval(heartbeat);
    clearTimeout(retry);
    welcome = false;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      socket.close();
      socket = null;
    }
  }
  function close() { closing = true; clear(); }
  function failed(code) {
    clear();
    if (closing) return;
    if (joined && attempt < 4 && ['network','duplicate','timeout'].includes(code)) {
      status('reconnecting');
      retry = setTimeout(start,1000 * 2 ** attempt++);
    } else {
      close();
      status(code);
    }
  }
  function start() {
    if (closing) return;
    try { socket = new WebSocket(service + room); }
    catch { failed('network'); return; }
    deadline = setTimeout(()=>failed('timeout'),15000);
    socket.onopen = () => socket.send(JSON.stringify({type:'join',...profile}));
    socket.onclose = e => failed(e.code===4001?'full':e.code===4008?'rate':'network');
    socket.onmessage = e => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      lastSeen = Date.now();
      if (!welcome && msg.type==='error') return failed(msg.code);
      if (msg.type==='welcome') {
        selfId=msg.self.id;
        clearTimeout(deadline);
        welcome = joined = true;
        attempt = 0;
        heartbeat = setInterval(()=>{
          if (Date.now()-lastSeen > 75000) { failed('network'); return; }
          send({type:'ping'});
        },25000);
      }
      if(msg.type==='style' && typeof msg.wear==='string' && msg.id===selfId) profile.wear=msg.wear;
      if (welcome && msg.type!=='pong') receive(msg);
    };
  }
  // Assign the caller's connection handle before a synchronous socket error.
  queueMicrotask(start);
  return {send, close};
}
