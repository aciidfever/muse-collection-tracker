// Comments on shared setlists
import { commentsApi } from "../lib/game-social.js";
import { SETLISTS } from "../lib/setlists.js";

const api = commentsApi(SETLISTS);
export const onRequestGet = api.get;
export const onRequestPost = api.post;
export const onRequestDelete = api.remove;
