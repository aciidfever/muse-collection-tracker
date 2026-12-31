// what Muse Sorter shares to other apps
import { SONGS } from "/sorter-songs.js?v=1";
import { rankingPicture } from "/game-share.js?v=1";

export const rankingShare = ids => ({
  text: `My favorite Muse song is ${SONGS.get(ids[0]).title}. What's yours?`, path: "muse-sorter.html", file: "my-muse-ranking.png",
  picture: () => rankingPicture(ids.slice(0, 10).map(id => SONGS.get(id)).map(({ title, release }) => ({ title, release: release.name, cover: release.cover && `/images/sorter/covers/${release.cover}.webp` })))
});
