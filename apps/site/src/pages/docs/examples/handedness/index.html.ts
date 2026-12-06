import example from "../../../../works/handedness/index.html?raw";

export const GET = () => new Response(example, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
