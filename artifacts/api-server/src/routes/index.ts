import { Router, type IRouter } from "express";
import healthRouter from "./health";
import timRouter from "./tim";

const router: IRouter = Router();

router.use(healthRouter);
router.use(timRouter);

export default router;