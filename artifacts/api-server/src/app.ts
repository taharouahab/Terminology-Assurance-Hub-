import express, { type Express, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// The concepts endpoint receives thousands of concepts as JSON; the 100 kB default is far too small.
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.use("/api", router);

// Always answer with JSON so the browser can show a meaningful message
// instead of failing to parse Express's default HTML error page.
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: "The file is too large. The maximum size is 25 MB.",
      LIMIT_FIELD_VALUE: "The workbook data is too large to upload.",
      LIMIT_UNEXPECTED_FILE: "Unexpected file field. Use the file field.",
    };
    const status = err.code === "LIMIT_FILE_SIZE" || err.code === "LIMIT_FIELD_VALUE" ? 413 : 400;
    res.status(status).json({ error: messages[err.code] ?? `Upload failed: ${err.message}` });
    return;
  }

  const status =
    typeof (err as { status?: unknown })?.status === "number"
      ? (err as { status: number }).status
      : 500;
  req.log?.error({ err }, "Unhandled request error");
  res.status(status).json({
    error:
      status === 413
        ? "The request is too large."
        : err instanceof Error && status < 500
          ? err.message
          : "Internal server error.",
  });
});

export default app;
