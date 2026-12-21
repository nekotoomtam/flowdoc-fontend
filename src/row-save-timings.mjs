// Local User Timing only. Keep the last pair and the slowest completed
// post-JSON interval, without keeping references to drafts or DOM nodes.
export function rowSaveTimings(clock=performance){
  const stateName='flowdoc:row-save-state-ready';
  const frameName='flowdoc:row-save-frame-ready';
  const slowestName='flowdoc:row-save-slowest';
  let serial=0,slowest=-1;
  function measure(name,start,end,detail){
    try{
      clock.clearMeasures(name);
      clock.measure(name,{start,end,detail});
    }catch{/* Timing must never change the outcome of a save. */}
  }
  return {
    cancel(){serial++;},
    start(read,revision){
      const ticket=++serial;
      let ready;
      return {
        state(){
          if(ticket!==serial||ready!==undefined)return;
          ready=clock.now();
          try{clock.clearMeasures(frameName);}catch{}
          measure(stateName,read,ready,{revision});
        },
        frame(){
          if(ticket!==serial||ready===undefined)return;
          const end=clock.now();
          serial++;
          const detail={revision,stateMs:ready-read,frameMs:end-ready};
          measure(frameName,ready,end,detail);
          if(end-read>slowest){
            slowest=end-read;
            measure(slowestName,read,end,detail);
          }
        }
      };
    }
  };
}
