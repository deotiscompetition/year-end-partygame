// Adjust the drawing buffer only after a sustained change in frame time.
export function raceResolution(){
  let quality=3,elapsed=0,frames=0;
  return (w:number,h:number,dt:number)=>{
    elapsed+=dt;frames++;
    if(elapsed>2200){
      const mean=elapsed/frames;
      if(mean>35)quality=Math.max(1.5,quality-.5);
      else if(mean<19)quality=Math.min(3,quality+.5);
      elapsed=frames=0;
    }
    return Math.min(Math.max(1.25,devicePixelRatio),quality,Math.sqrt(3840000/(w*h)));
  };
}
