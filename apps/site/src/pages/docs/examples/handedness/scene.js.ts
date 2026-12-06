import scene from "../../../../works/handedness/scene.js?raw";

export const GET = () => new Response(scene, {
  headers: { "Content-Type": "text/javascript; charset=utf-8" },
});
