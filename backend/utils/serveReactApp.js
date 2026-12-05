import { fileURLToPath } from "node:url";

const reactAppPath = fileURLToPath(new URL("../../frontend/dist/index.html", import.meta.url));

export const serveReactApp = (_req, res, next) => {
  res.sendFile(reactAppPath, (error) => {
    if (error) next(error);
  });
};
