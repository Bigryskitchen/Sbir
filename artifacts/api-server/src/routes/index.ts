import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sbirRouter from "./sbir";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sbirRouter);

export default router;
