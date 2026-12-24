/**
 * Preserve ordinary Node pipe/back-pressure. Observe nonempty chunks only
 * after the pipe's destination-write listener has run. This measures server
 * forwarding, never playback, identity or unique people.
 */
export function pipeForwardedListener(source,response,{
  startActive,insertSession,registerSession,closeSession,onError=()=>{},onEnd=()=>{},now=Date.now
}){
  let startedAt=null,endedAt=null,sessionId=null,releaseActive=null;
  const persistClose=(id,end)=>{
    Promise.resolve().then(()=>closeSession(id,end)).catch(onError);
  };
  const finalizeListener=()=>{
    if(endedAt!==null)return;
    endedAt=new Date(Math.max(now(),startedAt?.getTime()??0));
    source.removeListener('data',observe);
    releaseActive?.();
    releaseActive=null;
    if(sessionId!==null)persistClose(sessionId,endedAt);
    onEnd();
  };
  const observe=chunk=>{
    if(startedAt!==null||endedAt!==null||response.destroyed||response.writableEnded||
       response.writable===false||!chunk?.length)return;
    startedAt=new Date(now());
    source.removeListener('data',observe);
    releaseActive=startActive();
    // Never stall media forwarding or the active estimate on an analytics write.
    Promise.resolve().then(()=>insertSession(startedAt)).then(id=>{
      if(!id)return;
      if(endedAt!==null){persistClose(id,endedAt);return;}
      sessionId=id;
      registerSession(id);
    }).catch(onError);
  };
  response.once('close',finalizeListener);
  response.once('finish',finalizeListener);
  response.on('close',()=>{if(!response.writableEnded)source.destroy();});
  source.on('error',()=>response.destroy());
  source.pipe(response);
  // Pipe installs its own data listener first; no extra buffer or separate read.
  source.on('data',observe);
}
