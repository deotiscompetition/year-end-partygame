import { AVATAR_SIZE, BLANK_AVATAR } from "./avatar";

// Palette indexes share the same 20 × 20 format as hand-drawn faces.
const eyes = {
  round: ["0880","0810","0880","0880"],
  happy: ["0000","0880","8008"],
  wink: ["0000","8800","0088","8800"],
  sleepy: ["0000","0000","8888"],
  heart: ["30303","33333","03330","00300"],
  star: ["00200","22222","02220","02020"],
  cool: ["88888","81888","08880"],
  cross: ["8008","0880","0880","8008"],
  sad: ["0088","8800","0660","0660","0660"],
  wide: ["08880","81008","80808","80008","08880"],
  angry: ["8000","0880","0088","0880"],
  shine: ["08880","81188","81888","88818","08880"],
  dot: ["0000","0880","0880"],
  soft: ["0000","8008","0880"],
};
const mouths = {
  smile:["800008","088880"], open:["888888","833338","088880"],
  cat:["8008008","0880880"], flat:["888888"], oh:["0880","8008","0880"],
  tongue:["888888","003330","003330"], grin:["888888","811118","088880"],
  frown:["088880","800008"], tiny:["0880"], kiss:["8880","0088","8880"],
};
function face(name: string, left: keyof typeof eyes, mouth: keyof typeof mouths, right = left, blush = false) {
  const cells = BLANK_AVATAR.split("");
  function stamp(rows: string[], x: number, y: number, flip = false) {
    rows.forEach((row, j) => [...row].forEach((pixel, i) => {
      if (pixel !== "0") cells[(y+j)*AVATAR_SIZE+x+(flip ? row.length-1-i : i)] = pixel;
    }));
  }
  stamp(eyes[left], 2, 5);
  stamp(eyes[right], AVATAR_SIZE-2-eyes[right][0].length, 5, true);
  stamp(mouths[mouth], Math.floor((AVATAR_SIZE-mouths[mouth][0].length)/2), 12);
  if (blush) {
    stamp(["333","333"],1,10);
    stamp(["333","333"],16,10);
  }
  return { name, drawing: cells.join("") };
}

export const expressions = [
  face("방긋","round","smile","round",true), face("윙크","round","cat","wink",true),
  face("하트","heart","open"), face("반짝","star","grin"),
  face("신나","happy","open","happy",true), face("시크","cool","smile"),
  face("졸려","sleepy","oh"), face("울먹","sad","frown"),
  face("화들짝","wide","oh"), face("메롱","wink","tongue","round"),
  face("뽀뽀","soft","kiss","soft",true), face("결의","angry","flat"),
  face("빙글","cross","oh"), face("수줍","soft","tiny","soft",true),
  face("고양이","dot","cat"), face("초롱","shine","smile"),
  face("무표정","dot","flat"), face("활짝","happy","grin"),
  face("장난","cool","tongue"), face("감동","sad","smile","sad",true),
];
